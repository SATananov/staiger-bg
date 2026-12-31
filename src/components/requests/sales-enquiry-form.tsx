"use client";
import { Turnstile, useTurnstile } from "@/components/requests/turnstile";
import {useRef,useState,type FormEvent} from "react";
import type {Locale} from "@/config/locales";
import {BusinessEnquiryFields,enquiryCopy,submitBusinessForm} from "./business-enquiry-fields";
export function SalesEnquiryForm({locale,listing}:{locale:Locale;listing:string}){
 const ts=useTurnstile();
 const id=useRef<string|null>(null),[busy,setBusy]=useState(false),[reference,setReference]=useState(""),[error,setError]=useState(false);
 const c=enquiryCopy[locale];
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy||reference)return;
  if(!ts.token){setError(true);return;}
  const form=e.currentTarget;id.current??=crypto.randomUUID();setBusy(true);setError(false);
  try{setReference(await submitBusinessForm(form,"sales",locale,id.current,listing,ts.token));}
  catch{setError(true);}finally{setBusy(false);ts.reset();}
 }
 return <form onSubmit={submit} className="public-contact-panel" style={{display:"grid",gap:12,maxWidth:640}}>
  <label>{c.notes}<textarea name="notes" maxLength={4000} rows={5}/></label>
  <BusinessEnquiryFields locale={locale}/>
  <Turnstile locale={locale} action="sales" generation={ts.generation} onToken={ts.setToken} retry={ts.generation>0&&!ts.token}/>
  <button className="button button--primary" disabled={busy||!!reference}>{busy?c.busy:c.send}</button>
  {reference&&<p role="status">{c.ok} · {reference}</p>}{error&&<p role="alert">{c.error}</p>}
 </form>;
}
