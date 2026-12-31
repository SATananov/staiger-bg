"use client";
import type {Locale} from "@/config/locales";
import {hrefFor} from "@/lib/routes";
import Link from "next/link";
export const enquiryCopy={
 bg:{name:"Име / фирма",email:"Имейл",phone:"Телефон",consent:"Съгласен съм данните ми да бъдат използвани за обработка на запитването.",privacy:"Поверителност",send:"Изпрати запитване",busy:"Изпращане…",ok:"Запитването е получено",error:"Изпращането не е потвърдено. Проверете данните и опитайте отново.",notes:"Допълнителни бележки",title:"Запитване за продажба"},
 en:{name:"Name / company",email:"Email",phone:"Phone",consent:"I agree to the use of my data to process this enquiry.",privacy:"Privacy",send:"Send enquiry",busy:"Sending…",ok:"Enquiry received",error:"Sending was not confirmed. Check the details and try again.",notes:"Additional notes",title:"Sales enquiry"},
 el:{name:"Όνομα / εταιρεία",email:"Email",phone:"Τηλέφωνο",consent:"Συμφωνώ με τη χρήση των δεδομένων μου για το αίτημα.",privacy:"Απόρρητο",send:"Αποστολή αιτήματος",busy:"Αποστολή…",ok:"Το αίτημα ελήφθη",error:"Η αποστολή δεν επιβεβαιώθηκε. Δοκιμάστε ξανά.",notes:"Πρόσθετες σημειώσεις",title:"Αίτημα αγοράς"},
 sr:{name:"Ime / firma",email:"Email",phone:"Telefon",consent:"Saglasan sam da se moji podaci koriste za obradu upita.",privacy:"Privatnost",send:"Pošalji upit",busy:"Slanje…",ok:"Upit je primljen",error:"Slanje nije potvrđeno. Pokušajte ponovo.",notes:"Dodatne napomene",title:"Upit za prodaju"}
};
export function BusinessEnquiryFields({locale}:{locale:Locale}){
 const c=enquiryCopy[locale];
 return <>
  <label>{c.name}<input name="name" required maxLength={160} autoComplete="name"/></label>
  <label>{c.email}<input name="email" type="email" maxLength={254} autoComplete="email"/></label>
  <label>{c.phone}<input name="phone" type="tel" maxLength={40} autoComplete="tel"/></label>
  <label style={{position:"absolute",left:"-10000px"}} aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label>
  <label style={{display:"flex",gap:8,alignItems:"start"}}><input name="consent" type="checkbox" required/>{c.consent}</label>
  <Link href={hrefFor(locale,"/legal/privacy")}>{c.privacy}</Link>
 </>;
}
export async function submitBusinessForm(form:HTMLFormElement,kind:"sales"|"transport",locale:Locale,submission:string,listing:string|undefined,turnstileToken:string){
 const f=new FormData(form),get=(k:string)=>String(f.get(k)??"").trim();
 const payload={name:get("name"),email:get("email"),phone:get("phone"),locale,pickup:get("pickup"),delivery:get("delivery"),
  load:get("load"),weight:get("weight"),dimensions:get("dimensions"),date:get("date"),
  notes:[get("notes"),get("distanceInfo")].filter(Boolean).join("\n")};
 const res=await fetch("/api/public-enquiries",{method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({submission,kind,listing,locale,turnstileToken,consent:f.get("consent")==="on",website:get("website"),payload})});
 if(!res.ok)throw new Error("not_confirmed");
 const data=await res.json() as {reference?:string};
 if(!data.reference)throw new Error("not_confirmed");
 return data.reference;
}
