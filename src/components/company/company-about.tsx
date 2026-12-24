"use client";
import {AboutSalesLink} from "./about-sales-link";
import Image from "next/image";
import Link from "next/link";
import {useEffect,useState} from "react";
import type {Locale} from "@/config/locales";
import type {PageText} from "@/lib/site-content/model";
import {photoSlots,photoLabels,type PhotoSlot} from "@/lib/site-content/photo-slots";
import {getDictionary} from "@/lib/i18n";
import {hrefFor} from "@/lib/routes";
import styles from "./company-about-experience.module.css";
import brandStyles from "../transport/transport-truck-brand.module.css";

const copy={
 bg:{profile:"Компанията",activities:"Нашите дейности",photo:"Илюстративно изображение",contact:"Свържете се с нас",service:"Нашият сервиз"},
 en:{profile:"The company",activities:"Our activities",photo:"Illustrative image",contact:"Contact us",service:"Our service"},
 el:{profile:"Η εταιρεία",activities:"Οι δραστηριότητές μας",photo:"Ενδεικτική εικόνα",contact:"Επικοινωνία",service:"Το σέρβις μας"},
 sr:{profile:"Kompanija",activities:"Naše delatnosti",photo:"Ilustrativna slika",contact:"Kontakt",service:"Naš servis"}
} satisfies Record<Locale,Record<string,string>>;
const fallback:Record<PhotoSlot,string>={
 office:"/images/about-editorial/about-sales-fleet.webp",
 service:"/images/service-editorial/service-workshop.webp",
 transport:"/images/transport-editorial/transport-white-lowloader.webp"
};

export function CompanyAbout({locale,content}:{locale:Locale;content:PageText}){
 const c=copy[locale],t=getDictionary(locale);
 const [available,setAvailable]=useState<Record<string,boolean>>({});
 const [failed,setFailed]=useState<Record<string,boolean>>({});
 const [heroFailed,setHeroFailed]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/public-about-photos",{signal:controller.signal,cache:"no-store"})
   .then(r=>r.ok?r.json():{}).then(setAvailable).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 function slotFor(i:number):PhotoSlot|undefined {
  const index=content.sections.length===7?i-1:i;
  return photoSlots[index];
 }
 function photo(slot:PhotoSlot){
  const published=available[slot]&&!failed[slot];
  return <div className={styles.photo}>
   <Image src={published?"/api/public-about-photos?slot="+slot:fallback[slot]}
    alt={published?photoLabels[locale][slot]:""} fill unoptimized={published}
    sizes="(max-width: 850px) 100vw, 45vw" className={styles.cover}
    onError={()=>setFailed(old=>({...old,[slot]:true}))}/>
   {slot==="transport"&&!published&&<Image src="/images/brand/logo-master.svg" alt="" width={640} height={150} unoptimized className={brandStyles.truckLogo}/>}
   {!published&&<span className={styles.caption}>{c.photo}</span>}
  </div>;
 }
 const first=content.sections.length===7?content.sections[0]:null;
 const activities=content.sections.map((section,i)=>({section,i})).filter(({i})=>!first||i!==0);
 return <div className={styles.layout}>
  <header className={styles.hero}>
   <div className={styles.heroMedia}>{!heroFailed&&<Image src="/images/about-editorial/about-diverse-hero.webp" alt="" fill priority sizes="100vw" className={styles.cover} onError={()=>setHeroFailed(true)}/>}</div>
   <div className={styles.heroCopy}><p className={styles.kicker}>STAIGER BG</p><h1>{content.title}</h1>
    <div className={styles.actions}><a className="button button--primary" href="#about-profile">{c.profile} ↓</a>
     <Link className={styles.heroLink} href={hrefFor(locale,"/contacts")}>{c.contact} →</Link></div>
   </div>
   {!heroFailed&&<span className={styles.caption}>{c.photo}</span>}
  </header>
  <section id="about-profile" className={styles.profile}>
   <p className={styles.kicker}>STAIGER BG / 01</p><h2>{c.profile}</h2><p className={styles.lead}>{content.lead}</p>
   {first&&<article className={styles.philosophy}><h3>{first.heading}</h3><p>{first.body}</p></article>}
  </section>
  <section className={styles.activities}>
   <p className={styles.kicker}>STAIGER BG / 02</p><h2>{c.activities}</h2>
   <div className={styles.stories}>{activities.map(({section,i})=>{
    const slot=slotFor(i);
    return <article key={i} id={"about-section-"+i} className={slot?styles.story:styles.textStory}>
     {slot&&photo(slot)}
     <div className={styles.storyCopy}><span className={styles.number} aria-hidden="true">{String(i+1).padStart(2,"0")}</span>
      <h3>{section.heading}</h3><p>{section.body}</p>{slot==="office"&&<AboutSalesLink locale={locale}/>}
     </div>
    </article>;
   })}</div>
  </section>
  <section className={styles.contact}><h2>{c.contact}</h2><div className={styles.actions}>
   <Link className="button button--primary" href={hrefFor(locale,"/contacts")}>{t.nav.contacts} →</Link>
   <Link className="button button--secondary" href={hrefFor(locale,"/service")}>{c.service}</Link>
  </div></section>
 </div>;
}
