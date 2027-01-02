"use client";
import {hasExtendedPostalCountry} from "@/lib/admin/postal-country-codes";
import {NAME_LOCALES,readCustomerNames,type CustomerNames} from "@/lib/admin/customer-names";
import {localeNames} from "@/config/locales";
import {countryDisplayName} from "@/lib/admin/admin-translations";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";

import Link from "next/link";
import dossier from "./customer-dossier.module.css";
import { useActionState, useEffect, useMemo, useState } from "react";
import { CUSTOMER_PATH,CUSTOMER_LIMITS,CONTACT_LIMIT,EMPTY_CONTACT,EMPTY_CUSTOMER,type CustomerAssignee,type CustomerContact } from "@/lib/admin/customer-model";
import { CUSTOMER_COUNTRIES,CUSTOMER_LANGUAGES,CUSTOMER_CURRENCIES,CUSTOMER_RELATIONSHIPS,CUSTOMER_CHANNELS,CUSTOMER_INTERESTS,EMPTY_CUSTOMER_PREFERENCES,countryInfo,countryTaxLabels,type InternationalCustomer,type InternationalCustomerRow,type InternationalSaveState } from "@/lib/admin/customer-international";
import {referenceCountries,referenceCountryFor,referenceSuggestions} from "@/lib/admin/customer-reference";
import styles from "../../admin.module.css";
import {CustomerCombobox} from "./customer-combobox";
import { saveCustomer } from "./actions";

type TextField = Exclude<keyof typeof CUSTOMER_LIMITS,"notes"|"country">|"postal_code"|"region";
type SelectField = "relationship"|"preferred_language"|"preferred_currency"|"contact_channel";

export function CustomerForm({customer,assignees,quoteFlow=false,quoteListing="",serviceRequest,rentalRequestId}:{customer?:InternationalCustomerRow;assignees:CustomerAssignee[];quoteFlow?:boolean;quoteListing?:string;rentalRequestId?:string;serviceRequest?:{id:string;name:string;phone:string;email:string}}){
  const {locale,t}=useAdminLocale();
  const [names,setNames]=useState<CustomerNames>(()=>readCustomerNames(customer));
  const [values,setValues]=useState<InternationalCustomer>(()=>customer??{...EMPTY_CUSTOMER,...EMPTY_CUSTOMER_PREFERENCES,country:"",contacts:[],interests:[],...(serviceRequest?{kind:"person" as const,name:serviceRequest.name,phone:serviceRequest.phone,email:serviceRequest.email}:{})});
  const [country,setCountry]=useState<string>(()=>customer?(referenceCountryFor(values.country)?.code??"other"):"");
  const [languageChosen,setLanguageChosen]=useState(!!customer);
  const [state,action,pending]=useActionState<InternationalSaveState,FormData>(saveCustomer,{message:""});
  const [contactsOpen,setContactsOpen]=useState(false);
  const [confirmed,setConfirmed]=useState<string|null>(null);
  const info=CUSTOMER_COUNTRIES.find(c=>c.code===country);
  const labels=countryTaxLabels(values.country);
  const [postalRows,setPostalRows]=useState<Record<string,import("@/lib/admin/customer-reference").PostalRow[]>|null>(null);
  const [postalError,setPostalError]=useState(false);
  useEffect(()=>{
    if(!["BG","GR","RS"].includes(country)||postalRows)return;
    let active=true;
    setPostalError(false);
    import("@/lib/admin/customer-postal-data.json").then(data=>{if(active)setPostalRows(data.default as unknown as Record<string,import("@/lib/admin/customer-reference").PostalRow[]>);}).catch(()=>{if(active)setPostalError(true);});
    return ()=>{active=false;};
  },[country,postalRows]);
  const queryKey=JSON.stringify([country,values.city,values.region,values.postal_code]);
  const [remote,setRemote]=useState<{key:string;data:ReturnType<typeof referenceSuggestions>}|null>(null);
  useEffect(()=>{
    if(!hasExtendedPostalCountry(country))return;
    const controller=new AbortController();
    const [code,city,region,postal]=JSON.parse(queryKey) as string[];
    const timer=setTimeout(()=>{
      const params=new URLSearchParams({country:code,city,region,postal});
      fetch("/api/admin/postal-suggestions?"+params,{signal:controller.signal})
        .then(response=>response.ok?response.json():null)
        .then((data:ReturnType<typeof referenceSuggestions>|null)=>{
          if(data&&!controller.signal.aborted&&Array.isArray(data.regions)&&Array.isArray(data.cities)&&Array.isArray(data.postcodes))
            setRemote({key:queryKey,data});
        }).catch(()=>{});
    },220);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[country,queryKey]);
  const localSuggestions=useMemo(()=>referenceSuggestions(country,values.city,values.region,values.postal_code,postalRows?.[country]??[]),[country,values.city,values.region,values.postal_code,postalRows]);
  const suggestions=hasExtendedPostalCountry(country)&&remote?.key===queryKey?remote.data:localSuggestions;
  const update=(key:TextField,value:string)=>{setConfirmed(null);setValues(old=>({...old,[key]:value}));};
  const changeContact=(index:number,key:keyof CustomerContact,value:string)=>{setConfirmed(null);setValues(old=>({...old,contacts:old.contacts.map((c,i)=>i===index?{...c,[key]:value}:c)}));};
  function changeCountry(choice:string){
    if(country===choice)return;
    const selected=referenceCountries.find(c=>c.code===choice);
    const language=CUSTOMER_COUNTRIES.find(c=>c.code===choice)?.language??"en";
    setCountry(choice);setConfirmed(null);
    const previous=referenceCountries.find(c=>c.code===country)?.dial;
    const next=selected?.dial;
    setValues(old=>({...old,country:selected?.label??"",
      ...(old.country!==selected?.label?{region:"",city:"",postal_code:""}:{}),
      phone:!old.phone||old.phone===previous?(next??""):old.phone,
      preferred_language:languageChosen?old.preferred_language:language}));
  }
  const field=(key:TextField,label:string,type="text",required=false,placeholder?:string)=><label className={styles.field}>{t(label)}<input name={key} type={type} required={required} maxLength={key==="postal_code"?20:key==="region"?100:CUSTOMER_LIMITS[key]} value={values[key]} placeholder={placeholder?t(placeholder):undefined} onChange={event=>update(key,event.target.value)}/></label>;
  const select=<K extends SelectField,>(key:K,label:string,options:readonly {value:InternationalCustomer[K];label:string}[])=><label className={styles.field}>{t(label)}<select name={key} value={values[key]} onChange={event=>{
    const option=options.find(o=>o.value===event.target.value);
    if(!option)return;
    if(key==="preferred_language")setLanguageChosen(true);
    setConfirmed(null);
    setValues(old=>({...old,[key]:option.value}));
  }}>{options.map(o=><option key={o.value} value={o.value}>{t(o.label)}</option>)}</select></label>;

  return <form action={action} className={styles.customerForm+" "+dossier.form}>
    <input type="hidden" name="id" value={customer?.id??""}/>
    <input type="hidden" name="version" value={customer?.version??""}/>
    {!customer&&serviceRequest&&<input type="hidden" name={rentalRequestId?"rentalRequest":"serviceRequest"} value={serviceRequest.id}/>}
    {!customer&&quoteFlow&&<><input type="hidden" name="quoteFlow" value="1"/><input type="hidden" name="quoteListing" value={quoteListing}/></>}
    {postalError&&["BG","GR","RS"].includes(country)&&<p role="alert">{t("Пощенските предложения не се заредиха. Въведете адреса ръчно или опитайте пак.")}</p>}
    {state.message&&<p className={styles.notice} role="alert">{t(state.message)}</p>}
    <section className={styles.customerFormSection+" "+dossier.card} aria-label={t("Държава на клиента")}>
      <h2 className={styles.customerSectionHeading}>{t("Държава на клиента")}</h2>
      <div className={styles.dossierGrid}>
        <label className={styles.field}>{t("Държава")}<select value={country} required onChange={e=>changeCountry(e.target.value)}>
          <option value="" disabled>{t("Изберете държава")}</option>
          {referenceCountries.map(c=><option key={c.code} value={c.code}>{countryDisplayName(locale,c.code,c.label)}</option>)}
          <option value="other">{t("Друга държава")}</option>
        </select></label>
        {country==="other"&&<label className={styles.field}>{t("Наименование на държавата")}<input required maxLength={100} value={values.country} onChange={e=>{setConfirmed(null);setValues(old=>({...old,country:e.target.value}));}}/></label>}
      </div>
      {country&&customer&&<p className={styles.muted}>{t("При смяна на държавата проверете адреса, фирмените номера и телефона. Въведените данни се запазват за преглед.")}</p>}
    </section>
    <fieldset disabled={pending||!country} className={styles.customerFieldset}>
      {state.confirmation&&!!state.duplicates?.length&&<div className={styles.customerDuplicateWarning}>
        <strong>{t("Възможни дубликати")}</strong>
        <ul>{state.duplicates.map(row=><li key={row.id}><Link href={CUSTOMER_PATH+"/"+row.id} target="_blank" rel="noopener noreferrer">{row.name} · КЛ-{row.number.padStart(6,"0")}</Link>{row.archived?t(" (архивиран)"):""}</li>)}</ul>
        <label className={styles.customerCheck}><input type="checkbox" name="duplicateConfirmation" value={state.confirmation} checked={confirmed===state.confirmation} onChange={e=>setConfirmed(e.target.checked?state.confirmation??null:null)}/>{t("Проверих записите. Това е отделен клиент.")}</label>
      </div>}
      <div className={dossier.card}><h2 className={styles.customerSectionHeading}>{t("Основни данни")}</h2>
      <div className={styles.dossierGrid}>
        <label className={styles.field}>{t("Вид клиент")}<select name="kind" value={values.kind} onChange={event=>{
          const kind=event.target.value==="person"?"person":"company";
          setConfirmed(null);setValues(old=>({...old,kind,...(kind==="person"?{registration:"",vat:"",representative:""}:{})}));
        }}><option value="company">{t("Фирма")}</option><option value="person">{t("Физическо лице")}</option></select></label>
        {field("name",values.kind==="company"?t("Фирмено наименование"):t("Име и фамилия"),"text",true)}
        {select("relationship",t("Вид взаимоотношения"),CUSTOMER_RELATIONSHIPS)}
        <label className={styles.field}>{t("Отговорен служител на Щайгер БГ")}<select name="assignee" value={values.assignee??""} onChange={event=>{setConfirmed(null);setValues(old=>({...old,assignee:event.target.value||null}));}}><option value="">{t("Не е възложен")}</option>
          {values.assignee&&!assignees.some(a=>a.user_id===values.assignee)&&<option value={values.assignee}>{customer?.assignee_label??t("Недостъпен служител")}</option>}
          {assignees.map(a=><option key={a.user_id} value={a.user_id}>{a.label}</option>)}</select></label>
      </div>
      </div>
      <details className={styles.customerAccordion+" "+dossier.accordion}>
        <summary>{t("Изписвания по език")}</summary>
        <div className={styles.customerContactBody}>
          <p className={styles.muted}>{t("Въведете желаното изписване за всеки език. При празно поле се показва оригиналното име.")}</p>
          <div className={styles.dossierGrid}>{NAME_LOCALES.map(code=><label key={code} className={styles.field}>
            <span lang={code}>{localeNames[code]}</span>
            <input name={"localized_name_"+code} maxLength={180} value={names[code]??""}
              onChange={event=>{setConfirmed(null);setNames(old=>({...old,[code]:event.target.value}));}}/>
          </label>)}</div>
        </div>
      </details>
      <details className={styles.customerAccordion+" "+dossier.accordion}>
        <summary>{t("Адрес и фирмени данни")}</summary>

        <div className={styles.dossierGrid}>
          <input type="hidden" name="country" value={info?.label??values.country}/>
          <CustomerCombobox label={t("Област / регион")} name="region" value={values.region} maxLength={100}
            placeholder={t("Изберете или въведете")} options={suggestions.regions} filter
            onChange={value=>update("region",value)}
            hint={!suggestions.regions.length?t("За тази държава въведете региона ръчно."):undefined}/>
          <CustomerCombobox label={t("Населено място")} name="city" value={values.city} maxLength={100}
            placeholder={t("Търсене или ръчно въвеждане")} options={suggestions.cities}
            onChange={city=>{
              const matches=referenceSuggestions(country,city,values.region,"",postalRows?.[country]??[]).postcodes;
              setConfirmed(null);setValues(old=>{
                const previous=referenceSuggestions(country,old.city,old.region,"",postalRows?.[country]??[]).postcodes;
                const automatic=previous.length===1&&old.postal_code===previous[0];
                return {...old,city,postal_code:matches.length===1&&(!old.postal_code||automatic)?matches[0]:automatic?"":old.postal_code};
              });
            }}/>
          <CustomerCombobox label={t("Пощенски код")} name="postal_code" value={values.postal_code} maxLength={20}
            placeholder={t("Изберете или въведете")} options={suggestions.postcodes}
            onChange={value=>{
              setConfirmed(null);
              setValues(old=>value===old.postal_code?old:{...old,postal_code:value,city:"",region:""});
            }}
            hint={suggestions.postcodes.length?t("Предложения")+": "+suggestions.postcodes.length:t("Изберете населено място или въведете кода ръчно.")}/>
          {field("address",t("Улица, номер и адрес"))}
          {values.kind==="company"?<>{field("registration",labels.registration,"text",false,labels.registrationHint)}{field("vat",labels.vat,"text",false,labels.taxHint)}{field("representative",t("Представляващ (МОЛ)"))}</>:<><input type="hidden" name="registration" value=""/><input type="hidden" name="vat" value=""/><input type="hidden" name="representative" value=""/></>}
        </div>
      </details>
      <p className={styles.muted}>{t("Изберете държава и въведете пощенски код или населено място. Изберете подходящото предложение и проверете адреса.")}</p>
      <section className={styles.customerFormSection+" "+dossier.card} aria-label={t("Основни контакти")}>
        <h2 className={styles.customerSectionHeading}>{t("Основни контакти на клиента")}</h2>
        <div className={styles.dossierGrid}>
          {field("email",t("Имейл"),"email")}
          {field("phone",t("Телефон (с международен код)"),"tel",false,countryInfo(values.country)?.phone)}
        </div>
      </section>
      <details className={styles.customerAccordion+" "+dossier.accordion} open={contactsOpen} onToggle={event=>setContactsOpen(event.currentTarget.open)}>
        <summary>{t("Допълнителни лица за контакт при клиента")} · {values.contacts.length}</summary>
        <div className={styles.customerContactBody}>
          {!values.contacts.length&&<p className={styles.muted}>{t("Добавете лице за контакт, ако е необходимо.")}</p>}
          {values.contacts.map((contact,i)=><div className={styles.customerContact} key={i}>
            <div className={styles.staffHeading}><h3>{t("Лице за контакт")} {i+1}</h3><button type="button" className={styles.secondary} onClick={()=>{setConfirmed(null);setValues(old=>({...old,contacts:old.contacts.filter((_,index)=>index!==i)}));}}>{t("Премахни")}</button></div>
            <div className={styles.dossierGrid}>
              <label className={styles.field}>{t("Име")}<input name={"contactName"+i} value={contact.name} maxLength={160} onChange={e=>changeContact(i,"name",e.target.value)}/></label>
              <label className={styles.field}>{t("Длъжност")}<input name={"contactPosition"+i} value={contact.position} maxLength={100} onChange={e=>changeContact(i,"position",e.target.value)}/></label>
              <label className={styles.field}>{t("Имейл")}<input name={"contactEmail"+i} value={contact.email} maxLength={254} inputMode="email" onChange={e=>changeContact(i,"email",e.target.value)}/></label>
              <label className={styles.field}>{t("Телефон")}<input name={"contactPhone"+i} value={contact.phone} maxLength={60} type="tel" placeholder={info?.phone} onChange={e=>changeContact(i,"phone",e.target.value)}/></label>
            </div>
          </div>)}
          <button type="button" className={styles.secondary} disabled={values.contacts.length>=CONTACT_LIMIT} onClick={()=>{setConfirmed(null);setContactsOpen(true);setValues(old=>({...old,contacts:[...old.contacts,{...EMPTY_CONTACT}]}));}}>{t("+ Добави лице за контакт")}</button>
        </div>
      </details>
      <details className={styles.customerAccordion+" "+dossier.accordion}>
        <summary>{t("Търговски предпочитания")}</summary>
        <div className={styles.customerContactBody}>
          <div className={styles.dossierGrid}>
            {select("preferred_language",t("Предпочитан език за кореспонденция"),CUSTOMER_LANGUAGES)}
            {select("preferred_currency",t("Предпочитана валута"),CUSTOMER_CURRENCIES)}
            {select("contact_channel",t("Предпочитан начин за контакт"),CUSTOMER_CHANNELS)}
          </div>
          <fieldset className={styles.customerInterestGroup}><legend>{t("Интерес към")}</legend><div className={styles.customerInterestOptions}>{CUSTOMER_INTERESTS.map(item=><label key={item.value} className={styles.customerCheck}><input type="checkbox" name="interests" value={item.value} checked={values.interests.includes(item.value)} onChange={e=>{const checked=e.target.checked;setConfirmed(null);setValues(old=>({...old,interests:checked?[...old.interests,item.value]:old.interests.filter(v=>v!==item.value)}));}}/>{t(item.label)}</label>)}</div></fieldset>
        </div>
      </details>
      <details className={styles.customerAccordion+" "+dossier.accordion}>
        <summary>{t("Служебни бележки")}</summary>
        <div className={styles.customerContactBody}><label className={styles.field}>{t("Бележки")}<textarea name="notes" value={values.notes} maxLength={CUSTOMER_LIMITS.notes} rows={4} onChange={event=>{setConfirmed(null);setValues(old=>({...old,notes:event.target.value}));}}/></label></div>
      </details>
      <div className={styles.dossierSave+" "+dossier.save}>{customer&&<Link className={styles.secondary} href={CUSTOMER_PATH}>{t("Отказ")}</Link>}<button className={styles.button} type="submit" disabled={pending} aria-busy={pending}>{pending?t("Запазване…"):customer?t("Запази промените"):t("Създай клиент")}</button></div>
    </fieldset>
  </form>;
}
