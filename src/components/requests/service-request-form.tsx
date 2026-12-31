"use client";
import { Turnstile, useTurnstile } from "@/components/requests/turnstile";
import {useRef,useState,type FormEvent} from "react";
import type {Locale} from "@/config/locales";
import {requestKinds,ownerships,serviceModes,parseServiceRequest,type RequestKind,type RequestPayload} from "@/lib/service-requests/model";
import {transportCities,countryCodes} from "@/services/transport-cities";
import {serviceRequestCopy} from "./service-request-copy";
import styles from "./service-request-form.module.css";

export function ServiceRequestForm({locale,initialKind,initialMode}:{locale:Locale;initialKind:RequestKind;initialMode:RequestPayload["mode"]}){
 const ts=useTurnstile();
 const c=serviceRequestCopy[locale];
 const [mode,setMode]=useState(initialMode),[busy,setBusy]=useState(false);
 const [reference,setReference]=useState(""),[error,setError]=useState("");
 const submission=useRef("");
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy)return;
  const form=new FormData(event.currentTarget);
  const fields=Object.fromEntries(form.entries());
  const payload=parseServiceRequest(fields);
  if(!payload||fields.website||!ts.token){setError(c.error);return;}
  if(!submission.current)submission.current=crypto.randomUUID();
  setBusy(true);setError("");
  try{
   const response=await fetch("/api/service-requests",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({submission:submission.current,payload,consent:fields.consent==="on",website:fields.website,turnstileToken:ts.token})});
   const result=await response.json() as {reference?:string};
   if(!response.ok||!result.reference){setError(response.status===429?c.rate:c.error);return;}
   setReference(result.reference);
  }catch{setError(c.error);}finally{setBusy(false);ts.reset();}
 }
 if(reference)return <section className={styles.success} role="status">
  <h2>{c.success}</h2><p>{c.reference} · <strong>{reference}</strong></p><p>{c.next}</p>
  <button type="button" className="button button--primary" onClick={()=>{submission.current="";setReference("");setError("");setMode(initialMode);}}>{c.again}</button>
 </section>;
 return <form className={styles.form} onSubmit={submit}>
  <fieldset disabled={busy}><legend>{c.title}</legend>
   <div className={styles.grid}>
    <label>{c.kind}<select name="kind" defaultValue={initialKind}>{requestKinds.map((k,i)=><option key={k} value={k}>{c.kinds[i]}</option>)}</select></label>
    <label>{c.ownership}<select name="ownership" defaultValue="personal">{ownerships.map((k,i)=><option key={k} value={k}>{c.owners[i]}</option>)}</select></label>
    <label>{c.mode}<select name="mode" value={mode} onChange={e=>setMode(e.target.value as RequestPayload["mode"])}>{serviceModes.map((k,i)=><option key={k} value={k}>{c.modes[i]}</option>)}</select></label>
    <label>{c.model}<input name="model" required maxLength={160}/></label>
    <label>{c.code}<input name="code" maxLength={100}/></label>
    <label>{c.date}<input name="date" type="date"/></label>
    {mode==="mobile"&&<>
     <label>{c.city}<input name="city" list="service-cities" required maxLength={100} placeholder={c.otherCity}/>
      <datalist id="service-cities">{countryCodes.flatMap(code=>transportCities[code].map(city=><option key={code+city.id} value={locale==="bg"?city.bg:city.name}/>))}</datalist>
     </label>
     <label>{c.address}<input name="address" maxLength={300}/></label>
    </>}
    {mode==="workshop"&&<><input type="hidden" name="city" value="Кърджали"/><input type="hidden" name="address" value=""/></>}
    <label className={styles.full}>{c.description}<textarea name="description" required maxLength={4000} rows={5}/></label>
   </div>
  </fieldset>
  <fieldset disabled={busy}><legend>{c.contact}</legend><p>{c.contactHint}</p>
   <div className={styles.grid}>
    <label className={styles.full}>{c.replyLanguage}<select name="replyLanguage" defaultValue={locale}><option value="bg">Български</option><option value="en">English</option><option value="el">Ελληνικά</option><option value="sr">Srpski</option></select></label>
    <label className={styles.full}>{c.name}<input name="name" required maxLength={160} autoComplete="name"/></label>
    <label>{c.phone}<input name="phone" type="tel" maxLength={40} autoComplete="tel"/></label>
    <label>{c.email}<input name="email" type="email" maxLength={254} autoComplete="email"/></label>
   </div>
  </fieldset>
  <label className={styles.trap} aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label>
  <label className={styles.consent}><input type="checkbox" name="consent" required/>{c.consent}</label>
  {error&&<p role="alert" className={styles.error}>{error}</p>}
  <Turnstile locale={locale} action="service" generation={ts.generation} onToken={ts.setToken} retry={ts.generation>0&&!ts.token}/>
  <button className="button button--primary" disabled={busy} type="submit">{busy?c.sending:c.send} →</button>
 </form>;
}
