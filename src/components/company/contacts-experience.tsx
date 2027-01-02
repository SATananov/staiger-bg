"use client";
import requestStyles from "@/components/requests/request-section.module.css";
import {RequestDisclosure} from "@/components/requests/request-disclosure";
import { Turnstile, useTurnstile } from "@/components/requests/turnstile";
import Image from "next/image";
import Link from "next/link";
import {useState,type FormEvent} from "react";
import type {Locale} from "@/config/locales";
import {hrefFor} from "@/lib/routes";
import type {SiteSettings} from "@/lib/site-settings";
import {contactRecipient,telephoneHref} from "@/lib/site-contact-presentation";
import {contacts as companyLocations} from "@/services/company";
import styles from "./contacts-experience.module.css";

const departments=["sales","rentals","service","transport"] as const;
type Department=typeof departments[number];
const copy={
 bg:{title:"Свържете се със STAIGER BG",lead:"Изберете отдел или подгответе запитване до нашия екип.",call:"Обади се",request:"Запитване",teams:"Нашите отдели",sales:"Продажби",rentals:"Наеми",service:"Сервиз",transport:"Транспорт",mobile:"Мобилен сервиз",form:"Подгответе запитване",department:"Отдел",name:"Вашето име",email:"Имейл",phone:"Телефон (по желание)",message:"Как можем да помогнем?",open:"Отвори имейла",note:"Ще се отвори пощенският ви клиент. Потвърдете изпращането там.",locations:"Офис и сервиз",office:"Офис",workshop:"Сервизна база",image:"Илюстративно изображение",servicePage:"Към сервиза"},
 en:{title:"Contact STAIGER BG",lead:"Choose a department or prepare an enquiry for our team.",call:"Call",request:"Enquiry",teams:"Our departments",sales:"Sales",rentals:"Rentals",service:"Service",transport:"Transport",mobile:"Mobile service",form:"Prepare an enquiry",department:"Department",name:"Your name",email:"Email",phone:"Phone (optional)",message:"How can we help?",open:"Open email",note:"Your email client will open. Confirm sending there.",locations:"Office and workshop",office:"Office",workshop:"Workshop",image:"Illustrative image",servicePage:"Service page"},
 el:{title:"Επικοινωνία με STAIGER BG",lead:"Επιλέξτε τμήμα ή ετοιμάστε ένα αίτημα.",call:"Καλέστε",request:"Αίτημα",teams:"Τα τμήματά μας",sales:"Πωλήσεις",rentals:"Μισθώσεις",service:"Σέρβις",transport:"Μεταφορές",mobile:"Κινητό σέρβις",form:"Προετοιμασία αιτήματος",department:"Τμήμα",name:"Το όνομά σας",email:"Email",phone:"Τηλέφωνο (προαιρετικό)",message:"Πώς μπορούμε να βοηθήσουμε;",open:"Άνοιγμα email",note:"Επιβεβαιώστε την αποστολή στην εφαρμογή email.",locations:"Γραφείο και συνεργείο",office:"Γραφείο",workshop:"Συνεργείο",image:"Ενδεικτική εικόνα",servicePage:"Προς το σέρβις"},
 sr:{title:"Kontaktirajte STAIGER BG",lead:"Izaberite odeljenje ili pripremite upit za naš tim.",call:"Pozovite",request:"Upit",teams:"Naša odeljenja",sales:"Prodaja",rentals:"Najam",service:"Servis",transport:"Transport",mobile:"Mobilni servis",form:"Pripremite upit",department:"Odeljenje",name:"Vaše ime",email:"Email",phone:"Telefon (opciono)",message:"Kako možemo pomoći?",open:"Otvori email",note:"Potvrdite slanje u email programu.",locations:"Kancelarija i servis",office:"Kancelarija",workshop:"Servisna baza",image:"Ilustrativna slika",servicePage:"Ka servisu"}
} satisfies Record<Locale,Record<string,string>>;

export function ContactsExperience({locale,contacts}:{locale:Locale;contacts:SiteSettings["contacts"]}){
 const ts=useTurnstile();
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 const c=copy[locale];
 const [requestOpen,setRequestOpen]=useState(false);
 const [department,setDepartment]=useState<Department>("sales");
 const phones:Partial<Record<Department,string>>={sales:contacts.salesPhone,rentals:contacts.rentalsPhone,service:contacts.servicePhone};
 const tel=telephoneHref;
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy)return;
  if(!ts.token){setError(true);return;}
  const data=new FormData(event.currentTarget);
  setBusy(true);setError(false);
  try {
   const response=await fetch("/api/contact-verification",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:ts.token})});
   if(!response.ok){setError(true);return;}
  } catch {setError(true);return;} finally {setBusy(false);ts.reset();}
  const recipient=contactRecipient(contacts,department);
  const body=[c.name+": "+String(data.get("name")??""),c.email+": "+String(data.get("email")??""),c.phone+": "+String(data.get("phone")??""),"",String(data.get("message")??"")].join("\n");
  window.location.href="mailto:"+recipient+"?subject="+encodeURIComponent(c.request+" — "+c[department])+"&body="+encodeURIComponent(body);
 }
 return <main id="main-content" className="page"><div className="container">
  <nav className="breadcrumbs" aria-label="Breadcrumb"><ol><li><Link href={hrefFor(locale,"")}>{({bg:"Начало",en:"Home",el:"Αρχική",sr:"Početna"})[locale]}</Link></li><li aria-current="page">{({bg:"Контакти",en:"Contacts",el:"Επικοινωνία",sr:"Kontakt"})[locale]}</li></ol></nav>
  <div className={styles.layout}>
   <header className={styles.hero}>
    <div className={styles.heroCopy}><p className={styles.kicker}>STAIGER BG</p><h1>{c.title}</h1><p>{c.lead}</p>
     <div className={styles.actions}><a className="button button--primary" href="#contact-request" onClick={()=>setRequestOpen(true)}>{c.request} ↓</a><a className={styles.heroPhone} href={tel(contacts.salesPhone)}>{c.call} →</a></div>
    </div>
    <div className={styles.heroPhoto}>
     <Image src="/images/contacts-editorial/contacts-yard.webp" alt="" fill priority sizes="(max-width: 850px) 100vw, 58vw" className={styles.cover}/>
     <svg className={styles.logo} viewBox="0 0 1536 1024" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><image href="/images/brand/logo-master.svg" x="835" y="515" width="130" height="31"/></svg>
     <span className={styles.caption}>{c.image}</span>
    </div>
   </header>
   <section><p className={styles.kicker}>STAIGER BG / 01</p><h2>{c.teams}</h2>
    <div className={styles.grid}>{departments.map((dept,i)=><article className={styles.card} key={dept}>
     <span className={styles.number}>{String(i+1).padStart(2,"0")}</span><h3>{c[dept]}</h3>
     {phones[dept]&&<a className="text-link" href={tel(phones[dept]!)}>{phones[dept]}</a>}
     {dept==="service"&&<p>{c.mobile}<br/><a className="text-link" href={tel(contacts.mobileServicePhone)}>{contacts.mobileServicePhone}</a></p>}
     <div className={styles.cardActions}><a className="text-link" href="#contact-request" onClick={()=>{setDepartment(dept);setRequestOpen(true);}}>{c.request} →</a>
      {dept==="transport"&&<Link className="text-link" href={hrefFor(locale,"/transport")}>{c.transport} →</Link>}
     </div>
    </article>)}</div>
   </section>
   <section className={styles.location}><div className={styles.locationPhoto}>
    <Image src="/images/service-editorial/service-workshop.webp" alt="" fill sizes="(max-width: 850px) 100vw, 45vw" className={styles.cover}/>
    <span className={styles.caption}>{c.image}</span></div>
    <div className={styles.locationCopy}><p className={styles.kicker}>STAIGER BG / 02</p><h2>{c.locations}</h2>
     <p><strong>{c.office} · {companyLocations.locations[0].name}</strong><br/><a className="text-link" href={"mailto:"+contacts.officeEmail}>{contacts.officeEmail}</a></p>
     <p><strong>{c.workshop} · {companyLocations.locations[1].name}</strong><br/><a className="text-link" href={"mailto:"+contacts.serviceEmail}>{contacts.serviceEmail}</a></p>
     <Link className="text-link" href={hrefFor(locale,"/service")}>{c.servicePage} →</Link>
    </div>
   </section>
   <section className={requestStyles.section} id="contact-request"><div><p className={styles.kicker}>STAIGER BG / 03</p><h2>{c.form}</h2><p>{c.lead}</p><a className={requestStyles.phone} href={tel(contacts.salesPhone)}>{contacts.salesPhone}</a></div>
    <RequestDisclosure locale={locale} open={requestOpen} onOpenChange={setRequestOpen}><form className={styles.form} onSubmit={submit}>
     <label>{c.department}<select value={department} onChange={e=>setDepartment(e.target.value as Department)}>{departments.map(d=><option key={d} value={d}>{c[d]}</option>)}</select></label>
     <label>{c.name}<input name="name" autoComplete="name" required maxLength={120}/></label>
     <label>{c.email}<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
     <label>{c.phone}<input name="phone" type="tel" autoComplete="tel" maxLength={40}/></label>
     <label className={styles.full}>{c.message}<textarea name="message" rows={5} required maxLength={4000}/></label>
     <Turnstile locale={locale} action="contact" generation={ts.generation} onToken={ts.setToken} retry={ts.generation>0&&!ts.token}/>
     {error&&<p role="alert">{({bg:"Проверката не беше потвърдена. Опитайте отново.",en:"Verification was not confirmed. Try again.",el:"Ο έλεγχος δεν επιβεβαιώθηκε. Δοκιμάστε ξανά.",sr:"Provera nije potvrđena. Pokušajte ponovo."})[locale]}</p>}
     <button className="button button--primary" disabled={busy} type="submit">{c.open} →</button><p className={styles.full}>{c.note}</p>
    </form></RequestDisclosure>
   </section>

  </div>
 </div></main>;
}
