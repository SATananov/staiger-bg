"use client";
import {useState,useTransition} from "react";
import {contactKeys,defaultSiteSettings,validSettings,type SiteSettings,type ContactKey} from "@/lib/site-settings";
import {locales,localeNames,type Locale} from "@/config/locales";
import {updateSiteSettings} from "./actions";
import styles from "./editor.module.css";
const labels:Record<ContactKey,string>={rentalsPhone:"Телефон за наеми",salesPhone:"Телефон за продажби",servicePhone:"Телефон за сервиз",mobileServicePhone:"Мобилен сервиз",officeEmail:"Имейл на офиса",serviceEmail:"Имейл на сервиза"};
const textLabels={descriptor:"Надпис под логото",slogan:"Слоган",locations:"Градове във футъра",footerNote:"Допълнителен текст във футъра"};
type RecordInfo={draft:unknown;published:unknown;version:number;publishedVersion:number|null};
export function SiteSettingsEditor({initial,canPublish}:{initial:RecordInfo;canPublish:boolean}){
 const [record,setRecord]=useState(initial);
 const [form,setForm]=useState<SiteSettings>(validSettings(initial.draft)?initial.draft:validSettings(initial.published)?initial.published:defaultSiteSettings);
 const [locale,setLocale]=useState<Locale>("bg");
 const [tab,setTab]=useState<"contacts"|"brand"|"footer">("contacts");
 const [message,setMessage]=useState("");
 const [pending,start]=useTransition();
 const dirty=JSON.stringify(form)!==JSON.stringify(record.draft??record.published??defaultSiteSettings);
 const publishable=!!record.draft&&JSON.stringify(record.draft)!==JSON.stringify(record.published)&&!dirty;
 function submit(action:"save"|"publish"){
  if(action==="save"&&!validSettings(form)){setMessage("Проверете телефоните и имейлите.");return;}
  start(async()=>{
   try{
    const result=await updateSiteSettings(action,action==="save"?form:null,record.version);
    if("error" in result){setMessage(result.error??"Грешка.");return;}
    const next=result.data as RecordInfo;
    setRecord(next);setMessage(action==="save"?"Черновата е запазена.":"Промените са публикувани.");
   }catch{setMessage("Възникна грешка. Опитайте отново.");}
  });
 }
 function setText(key:keyof typeof textLabels,value:string){
  setForm(old=>({...old,text:{...old.text,[locale]:{...old.text[locale],[key]:value}}}));
 }
 const keys: (keyof typeof textLabels)[]=tab==="brand"?["descriptor","slogan"]:["locations","footerNote"];

 return <div className={styles.editor}>
  <header className={styles.toolbar}>
   <strong>Настройки на сайта</strong>
   <div className={styles.actions}>
    <button type="button" disabled={pending||!dirty}
     onClick={()=>submit("save")}>Запази</button>
    {canPublish&&<button type="button"
     disabled={pending||!publishable}
     onClick={()=>submit("publish")}>Публикувай</button>}
   </div>
  </header>

  {dirty&&<small>Незапазени промени</small>}
  {message&&<p role="status">{message}</p>}

  <nav className={styles.actions} aria-label="Общи елементи">
   {([["contacts","Контакти"],["brand","Хедър"],["footer","Футър"]] as const)
    .map(([id,label])=><button type="button" key={id}
     aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}
  </nav>

  <div className={styles.columns}>
   <section className={styles.fields}>
    <h2>{tab==="contacts"?"Контакти":tab==="brand"?"Хедър":"Футър"}</h2>

    {tab==="contacts"?<div className={styles.contactGrid}>
     {contactKeys.map(k=><label key={k}>{labels[k]}
      <input value={form.contacts[k]} maxLength={160}
       onChange={e=>{
        const value=e.target.value;
        setForm(old=>({...old,contacts:{...old.contacts,[k]:value}}));
       }}/>
     </label>)}
    </div>:<>
     <label>Език
      <select value={locale} onChange={e=>setLocale(e.target.value as Locale)}>
       {locales.map(l=><option key={l} value={l}>{localeNames[l]}</option>)}
      </select>
     </label>
     {keys.map(k=><label key={k}>{textLabels[k]}
      <input value={form.text[locale][k]} maxLength={500}
       onChange={e=>setText(k,e.target.value)}/>
     </label>)}
    </>}
   </section>

   <aside className={styles.preview}>
    <h2>Преглед</h2>

    {tab==="contacts"&&<div className={styles.contactPreview}>
     {contactKeys.map(k=><div key={k} className={styles.contactLine}>
      <span>{labels[k]}</span><strong>{form.contacts[k]||"—"}</strong>
     </div>)}
    </div>}

    {tab==="brand"&&<div className={styles.headerPreview}>
     <p>{form.contacts.rentalsPhone} · {form.contacts.salesPhone}</p>
     <p>{form.contacts.officeEmail}</p>
     <hr/>
     <strong>STAIGER <em>BG</em></strong>
     {form.text[locale].descriptor&&<p>{form.text[locale].descriptor}</p>}
     {form.text[locale].slogan&&<p>{form.text[locale].slogan}</p>}
    </div>}

    {tab==="footer"&&<div className={styles.footerPreview}>
     {contactKeys.map(k=><div key={k} className={styles.contactLine}>
      <span>{labels[k]}</span><strong>{form.contacts[k]||"—"}</strong>
     </div>)}
     {form.text[locale].locations&&<p>{form.text[locale].locations}</p>}
     {form.text[locale].footerNote&&<p>{form.text[locale].footerNote}</p>}
    </div>}
   </aside>
  </div>
 </div>;
}