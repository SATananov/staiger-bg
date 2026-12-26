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
  <header className={styles.toolbar}><div><strong>Общи елементи на сайта</strong><small>Версия {record.version} · {dirty?"Незапазени промени":publishable?"Чернова":"Запазено"}</small></div>
   <div className={styles.actions}><button disabled={pending||!dirty} onClick={()=>submit("save")}>Запази чернова</button><button disabled={pending||!canPublish||!publishable} onClick={()=>submit("publish")}>Публикувай</button></div>
  </header>
  {message&&<p role="status">{message}</p>}
  <div className={styles.columns}>
   <aside className={styles.preview}><h2>Преглед</h2>
    <div className={styles.headerPreview}><small>Хедър</small><p>{form.contacts.rentalsPhone} · {form.contacts.salesPhone}</p><p>{form.contacts.officeEmail}</p><strong>STAIGER <em>BG</em></strong><p>{form.text[locale].descriptor||"Надпис под логото"}</p><p>{form.text[locale].slogan||"Слоган"}</p></div>
    <div className={styles.footerPreview}><small>Футър</small>{contactKeys.map(k=><p key={k}>{labels[k]} · {form.contacts[k]}</p>)}<p>{form.text[locale].locations}</p><p>{form.text[locale].footerNote}</p></div>
   </aside>
   <section className={styles.fields}><div className={styles.actions}>
    {([["contacts","Контакти"],["brand","Хедър"],["footer","Футър"]] as const).map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)}>{label}</button>)}
   </div>
   {tab==="contacts"?contactKeys.map(k=><label key={k}>{labels[k]}<input value={form.contacts[k]} maxLength={160} onChange={e=>setForm(old=>({...old,contacts:{...old.contacts,[k]:e.target.value}}))}/></label>):<>
    <label>Език<select value={locale} onChange={e=>setLocale(e.target.value as Locale)}>{locales.map(l=><option key={l} value={l}>{localeNames[l]}</option>)}</select></label>
    {keys.map(k=><label key={k}>{textLabels[k]}<input maxLength={500} value={form.text[locale][k]} onChange={e=>setText(k,e.target.value)}/></label>)}
    <p>Празен надпис или слоган използва текущия текст на сайта.</p>
   </>}
   </section>
  </div>
 </div>;
}
