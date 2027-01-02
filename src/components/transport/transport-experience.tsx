"use client";
import requestStyles from "@/components/requests/request-section.module.css";
import {RequestDisclosure} from "@/components/requests/request-disclosure";
import { Turnstile, useTurnstile } from "@/components/requests/turnstile";
import Image from "next/image";
import Link from "next/link";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {Locale} from "@/config/locales";
import type {PageText} from "@/lib/site-content/model";
import {getDictionary} from "@/lib/i18n";
import {hrefFor} from "@/lib/routes";
import {contacts} from "@/services/company";
import {transportFields,type TransportLabels} from "@/services/transport-enquiry";
import {CargoMeasurements,EquipmentTypeField} from "../equipment/equipment-measurements";
import {BusinessEnquiryFields,enquiryCopy,submitBusinessForm} from "../requests/business-enquiry-fields";
import {TransportRouteFields} from "./transport-route-fields";
import styles from "./transport-experience.module.css";
import brandStyles from "./transport-truck-brand.module.css";

const copy={
 bg:{kicker:"Тежък и специализиран транспорт",request:"Подготви запитване",photo:"Илюстративно изображение",services:"Транспортни решения",form:"Данни за превоза",lead:"Опишете товара и маршрута, за да подготвите имейл до екипа.",labels:{pickup:"Място на товарене",delivery:"Място на разтоварване",load:"Вид на товара",weight:"Тегло",dimensions:"Дължина, ширина и височина",date:"Предпочитана дата"},send:"Отвори имейла",note:"Потвърдете изпращането в пощенския си клиент.",contact:"Контакти"},
 en:{kicker:" Heavy and specialist transport",request:"Prepare an enquiry",photo:"Illustrative image",services:"Transport solutions",form:"Transport details",lead:"Describe the load and route to prepare an email to our team.",labels:{pickup:"Pickup location",delivery:"Delivery location",load:"Load type",weight:"Weight",dimensions:"Length, width and height",date:"Preferred date"},send:"Open email",note:"Confirm sending in your email client.",contact:"Contacts"},
 el:{kicker:"Βαριές και ειδικές μεταφορές",request:"Προετοιμασία αιτήματος",photo:"Ενδεικτική εικόνα",services:"Λύσεις μεταφοράς",form:"Στοιχεία μεταφοράς",lead:"Περιγράψτε το φορτίο και τη διαδρομή για να ετοιμάσετε email.",labels:{pickup:"Σημείο παραλαβής",delivery:"Σημείο παράδοσης",load:"Τύπος φορτίου",weight:"Βάρος",dimensions:"Μήκος, πλάτος και ύψος",date:"Επιθυμητή ημερομηνία"},send:"Άνοιγμα email",note:"Επιβεβαιώστε την αποστολή στην εφαρμογή email.",contact:"Επικοινωνία"},
 sr:{kicker:"Teški i specijalizovani transport",request:"Pripremi upit",photo:"Ilustrativna slika",services:"Transportna rešenja",form:"Podaci o prevozu",lead:"Opišite teret i rutu da pripremite email timu.",labels:{pickup:"Mesto utovara",delivery:"Mesto istovara",load:"Vrsta tereta",weight:"Težina",dimensions:"Dužina, širina i visina",date:"Željeni datum"},send:"Otvori email",note:"Potvrdite slanje u email programu.",contact:"Kontakt"}
} satisfies Record<Locale,{kicker:string;request:string;photo:string;services:string;form:string;lead:string;labels:TransportLabels;send:string;note:string;contact:string}>;

export function TransportExperience({locale,content}:{locale:Locale;content:PageText}){
 const ts=useTurnstile();
 const c=copy[locale],t=getDictionary(locale);
 const [photos,setPhotos]=useState<Record<string,boolean>>({});
 const [failed,setFailed]=useState<Record<string,boolean>>({});
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/public-showcase-photos?page=transport",{signal:controller.signal,cache:"no-store"})
   .then(r=>r.ok?r.json():{}).then(setPhotos).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 const published=(slot:string,alt:string)=>photos[slot]&&!failed[slot]?
  <div className={styles.published}><Image src={"/api/public-showcase-photos?page=transport&slot="+slot} alt={alt} fill unoptimized sizes="(max-width: 850px) 100vw, 55vw" onError={()=>setFailed(old=>({...old,[slot]:true}))}/></div>:null;
 const submission=useRef<string|null>(null);
 const [busy,setBusy]=useState(false),[reference,setReference]=useState(""),[sendError,setSendError]=useState(false);
 const ec=enquiryCopy[locale];
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy||reference)return;
  if(!ts.token){setSendError(true);return;}
  const form=event.currentTarget;submission.current??=crypto.randomUUID();setBusy(true);setSendError(false);
  try{setReference(await submitBusinessForm(form,"transport",locale,submission.current,undefined,ts.token));}
  catch{setSendError(true);}finally{setBusy(false);ts.reset();}
 }
 return <main id="main-content" className="page"><div className="container">
  <nav className="breadcrumbs" aria-label={t.labels.breadcrumbs}><ol><li><Link href={hrefFor(locale,"")}>{t.nav.home}</Link></li><li aria-current="page">{content.title}</li></ol></nav>
  <div className={styles.layout}>
   <header className={styles.hero}><div className={styles.heroCopy}><p className={styles.kicker}>STAIGER BG</p><h1>{content.title}</h1><p className={styles.subtitle}>{c.kicker}</p><p>{content.lead}</p>
    <a className="button button--primary" href="#transport-form">{c.request} ↓</a></div>
    {published("transport-hero",content.title)??<div className={styles.heroPhoto}>
     <Image src="/images/transport-editorial/transport-white-lowloader.webp" alt="" fill sizes="(max-width: 850px) 100vw, 60vw" className={styles.image}/>
     <Image src="/images/brand/logo-master.svg" alt="" width={640} height={150} unoptimized className={brandStyles.truckLogo}/>
     <span className={styles.caption}>{c.photo}</span>
    </div>}
   </header>
   <section className={styles.services}><p className={styles.kicker}>STAIGER BG / 01</p><h2>{c.services}</h2>
    <div className={styles.grid}>{content.sections.map((section,i)=><article key={i} className={styles.card}>
     {i<3&&published("transport-"+i,section.heading)}
     <div className={styles.cardBody}><span className={styles.number} aria-hidden="true">{String(i+1).padStart(2,"0")}</span><h3>{section.heading}</h3><p>{section.body}</p></div>
    </article>)}</div>
   </section>
   <section className={requestStyles.section} id="transport-request"><div><p className={styles.kicker}>STAIGER BG / 02</p><h2>{c.form}</h2><p>{({bg:"Опишете товара и маршрута и оставете контакт за връзка.",en:"Describe the load and route and provide your contact details.",el:"Περιγράψτε το φορτίο και τη διαδρομή και δώστε στοιχεία επικοινωνίας.",sr:"Opišite teret i rutu i ostavite kontakt."} as const)[locale]}</p>
    <a className={requestStyles.phone} href={"mailto:"+contacts.officeEmail}>{contacts.officeEmail}</a></div>
    <RequestDisclosure locale={locale} id="transport-form" label={c.request}><form className={styles.form} onSubmit={submit}>
     <TransportRouteFields locale={locale}/>
     <EquipmentTypeField locale={locale} name="load"/>
     <CargoMeasurements locale={locale}/>
     {transportFields.filter(key=>key==="date").map(key=><label key={key}>{c.labels[key]}<input name={key} type={key==="date"?"date":"text"} required={key!=="date"} maxLength={key==="date"?undefined:180}/></label>)}
     <BusinessEnquiryFields locale={locale}/>
     <Turnstile locale={locale} action="transport" generation={ts.generation} onToken={ts.setToken} retry={ts.generation>0&&!ts.token}/>
     <button className="button button--primary" type="submit" disabled={busy||!!reference}>{busy?ec.busy:ec.send} →</button>
     {reference&&<p role="status">{ec.ok} · {reference}</p>}{sendError&&<p role="alert">{ec.error}</p>}
    </form></RequestDisclosure>
   </section>
   <Link className="text-link" href={hrefFor(locale,"/contacts")}>{c.contact} →</Link>
  </div>
 </div></main>;
}
