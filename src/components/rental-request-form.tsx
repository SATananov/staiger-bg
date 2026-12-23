"use client";
import {useRef,useState,type FormEvent} from "react";
import type {Locale} from "@/config/locales";
import {rentalCopy} from "./rental-request-copy";
import {parseRentalRequest} from "@/lib/rental-requests/model";
import styles from "./rental-request-form.module.css";
export function RentalRequestForm({locale,listingId}:{locale:Locale;listingId:string}){
 const c=rentalCopy[locale], submission=useRef<string|null>(null);
 const [transport,setTransport]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[reference,setReference]=useState("");
 async function send(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;
  const f=new FormData(e.currentTarget),get=(k:string)=>String(f.get(k)??"").trim();
  const payload=parseRentalRequest({listingId,locale,start:get("start"),end:get("end"),name:get("name"),
   phone:get("phone"),email:get("email"),city:get("city"),address:get("address"),notes:get("notes"),
   transport,operator:f.get("operator")==="on"});
  if(!payload||f.get("consent")!=="on"){setError(c.error);return;}
  submission.current??=crypto.randomUUID();setBusy(true);setError("");
  try{
   const response=await fetch("/api/rental-requests",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({submission:submission.current,payload,consent:true,website:get("website")})});
   const data=await response.json();
   if(!response.ok||typeof data.reference!=="string"){setError(response.status===429?c.rate:c.error);return;}
   setReference(data.reference);
  }catch{setError(c.error);}finally{setBusy(false);}
 }
 if(reference)return <section className={styles.card} role="status"><h2>{c.success}</h2><p>{c.reference} · <strong>{reference}</strong></p><p>{c.hint}</p>
  <button type="button" className="button button--primary" onClick={()=>{setReference("");setTransport(false);setError("");submission.current=null;}}>{c.again}</button></section>;
 return <form className={styles.card} onSubmit={send}>
  <p className={styles.hint}>{c.hint}</p>
  <fieldset><legend>{c.period}</legend><div className={styles.grid}>
   <label>{c.start}<input name="start" type="date" required/></label>
   <label>{c.end}<input name="end" type="date" required/></label>
  </div></fieldset>
  <fieldset><legend>{c.contact}</legend><div className={styles.grid}>
   <label>{c.name}<input name="name" autoComplete="name" maxLength={160} required/></label>
   <label>{c.phone}<input name="phone" type="tel" autoComplete="tel" maxLength={40}/></label>
   <label>{c.email}<input name="email" type="email" autoComplete="email" maxLength={254}/></label>
  </div></fieldset>
  <fieldset><legend>{c.location}</legend><div className={styles.grid}>
   <label>{c.city}<input name="city" autoComplete="address-level2" maxLength={100} required/></label>
   <label>{c.address}<input name="address" autoComplete="street-address" maxLength={300} required={transport}/></label>
  </div><div className={styles.checks}>
   <label><input type="checkbox" checked={transport} onChange={e=>setTransport(e.target.checked)}/>{c.transport}</label>
   <label><input type="checkbox" name="operator"/>{c.operator}</label>
  </div></fieldset>
  <label>{c.notes}<textarea name="notes" maxLength={4000} rows={3}/></label>
  <label className={styles.consent}><input type="checkbox" name="consent" required/>{c.consent}</label>
  <div className={styles.trap} aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off"/></div>
  {error&&<p role="alert">{error}</p>}
  <button type="submit" className="button button--primary" disabled={busy}>{busy?c.sending:c.send} →</button>
 </form>;
}
