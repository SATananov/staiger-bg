"use client";
import Image from "next/image";
import Link from "next/link";
import {useEffect,useState} from "react";
import type {Locale} from "@/config/locales";
import type {PageText} from "@/lib/site-content/model";
import {hrefFor} from "@/lib/routes";
import {contacts} from "@/services/company";
import styles from "./industrial-service.module.css";

const copy={
 bg:{call:"Обади се на сервиза",mobile:"Мобилен сервиз",email:"Изпрати запитване",details:"Подгответе информация за машината",model:"Модел и сериен номер",issue:"Описание на проблема",location:"Местоположение и удобна дата",contact:"Контакти",all:"Сервизни услуги",workshop:"В сервизната база",process:"Как протича обслужването",steps:["Приемане на заявка","Техническа диагностика","Уточняване и изпълнение на работата","Финална проверка"],illustration:"Илюстративно изображение",mobileLink:"Към мобилния сервиз",service:"Сервиз на подемна техника"},
 en:{call:"Call service",mobile:"Mobile service",email:"Send an enquiry",details:"Prepare your equipment details",model:"Model and serial number",issue:"Description of the issue",location:"Location and preferred date",contact:"Contacts",all:"Service options",workshop:"At the service workshop",process:"How servicing works",steps:["Receive the enquiry","Technical diagnosis","Agree and carry out the work","Final inspection"],illustration:"Illustrative image",mobileLink:"Explore mobile service",service:"Lifting equipment service"},
 el:{call:"Καλέστε το σέρβις",mobile:"Κινητό σέρβις",email:"Στείλτε αίτημα",details:"Στοιχεία εξοπλισμού",model:"Μοντέλο και σειριακός αριθμός",issue:"Περιγραφή προβλήματος",location:"Τοποθεσία και ημερομηνία",contact:"Επικοινωνία",all:"Υπηρεσίες σέρβις",workshop:"Στο συνεργείο",process:"Η διαδικασία σέρβις",steps:["Παραλαβή αιτήματος","Διάγνωση","Συμφωνία και εκτέλεση εργασιών","Τελικός έλεγχος"],illustration:"Ενδεικτική εικόνα",mobileLink:"Κινητό σέρβις",service:"Σέρβις ανυψωτικού εξοπλισμού"},
 sr:{call:"Pozovite servis",mobile:"Mobilni servis",email:"Pošaljite upit",details:"Pripremite podatke o opremi",model:"Model i serijski broj",issue:"Opis problema",location:"Lokacija i željeni datum",contact:"Kontakt",all:"Servisne usluge",workshop:"U servisnoj bazi",process:"Kako izgleda servis",steps:["Prijem upita","Tehnička dijagnostika","Dogovor i izvođenje radova","Završna provera"],illustration:"Ilustrativna slika",mobileLink:"Mobilni servis",service:"Servis podizne opreme"}
} satisfies Record<Locale,Record<string,string|string[]>>;

type Photo="hero"|"repair"|"inspection"|"mobile"|"workshop";
function EditorialPhoto({kind,label}:{kind:Photo;label:string}){
 const branded=kind==="hero"||kind==="inspection"||kind==="mobile";
 return <div className={styles.photoFrame}>
  <Image src={"/images/service-editorial/service-"+kind+".webp"} alt="" fill sizes="(max-width: 760px) 100vw, 55vw" className={styles.photo}/>
  {branded&&<Image src={kind==="mobile"?"/images/brand/logo-master.svg":"/images/brand/logo-master-white.svg"} alt="" width={640} height={150} unoptimized className={styles["brand_"+kind]}/>}
  <span className={styles.caption}>{label}</span>
 </div>;
}

export function IndustrialService({locale,content}:{locale:Locale;content:PageText}){
 const t=copy[locale];
 const [photos,setPhotos]=useState<Record<string,boolean>>({});
 const [failed,setFailed]=useState<Record<string,boolean>>({});
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/public-showcase-photos?page=service",{signal:controller.signal,cache:"no-store"})
   .then(r=>r.ok?r.json():{}).then(setPhotos).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 const published=(slot:string,alt:string)=>photos[slot]&&!failed[slot]?
  <div className={styles.published}><Image src={"/api/public-showcase-photos?page=service&slot="+slot} alt={alt} fill unoptimized sizes="(max-width: 760px) 100vw, 55vw" onError={()=>setFailed(old=>({...old,[slot]:true}))}/></div>:null;
 const phone="tel:"+contacts.servicePhone.replaceAll(" ","");
 const email=(subject:string)=>"mailto:"+contacts.serviceEmail+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent([t.model,t.issue,t.location].map(label=>label+": ").join("\n"));
 const mobileIndex=content.sections.findIndex(s=>/мобил|mobile|κινητό|mobil/i.test(s.heading));
 const mobile=mobileIndex>=0?content.sections[mobileIndex]:null;
 return <div className={styles.layout}>
  <header className={styles.hero}>
   <div className={styles.heroImage}>{published("service-hero",content.title)??<EditorialPhoto kind="hero" label={t.illustration}/>}</div>
   <div className={styles.intro}><p className={styles.kicker}>STAIGER BG</p><h1>{content.title}</h1><p>{content.lead}</p>
    <div className={styles.actions}><a className="button button--primary" href={phone}>{t.call} →</a><a className={styles.heroLink} href={email(content.title)}>{t.email} →</a></div>
   </div>
  </header>
  <section className={styles.section} aria-labelledby="service-options"><p className={styles.kicker}>STAIGER BG / 01</p><h2 id="service-options">{t.all}</h2>
   <div className={styles.cards}>{content.sections.map((section,i)=>i===mobileIndex?null:<article key={i} className={styles.card}>
    {published("service-"+i,section.heading)??<EditorialPhoto kind={i===0?"repair":"inspection"} label={t.illustration}/>}
    <div className={styles.cardBody}><span className={styles.number} aria-hidden="true">{String(i+1).padStart(2,"0")}</span><h3>{section.heading}</h3><p>{section.body}</p><a className="text-link" href={email(section.heading)}>{t.email} →</a></div>
   </article>)}</div>
  </section>
  <section className={styles.mobileFeature}>
   {(mobileIndex>=0?published("service-"+mobileIndex,t.mobile):null)??<EditorialPhoto kind="mobile" label={t.illustration}/>}
   <div className={styles.featureText}><p className={styles.kicker}>STAIGER BG / 02</p><h2>{mobile?.heading??t.mobile}</h2>{mobile&&<p>{mobile.body}</p>}
    <Link className="button button--primary" href={hrefFor(locale,"/service/mobile")}>{t.mobileLink} →</Link></div>
  </section>
  <section className={styles.workshop}><div className={styles.featureText}><p className={styles.kicker}>STAIGER BG / 03</p><h2>{t.workshop}</h2><p>{content.lead}</p></div>
   <EditorialPhoto kind="workshop" label={t.illustration}/>
  </section>
  <section className={styles.process}><h2>{t.process}</h2><ol>{t.steps.map((step,i)=><li key={step}><span aria-hidden="true">{String(i+1).padStart(2,"0")}</span>{step}</li>)}</ol></section>
  <section className={styles.prepare}><h2>{t.details}</h2><ul>{[t.model,t.issue,t.location].map(item=><li key={item}>{item}</li>)}</ul></section>
  <section className={styles.contact}><div><h2>{t.contact}</h2><a href={phone}>{contacts.servicePhone}</a></div>
   <div className={styles.actions}><a className="button button--primary" href={email(content.title)}>{t.email} →</a><Link className="button button--secondary" href={hrefFor(locale,"/contacts")}>{t.contact}</Link></div>
  </section>
 </div>;
}
