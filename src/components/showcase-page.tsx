"use client";
import Image from "next/image";
import Link from "next/link";
import {useEffect,useState} from "react";
import type {Locale} from "@/config/locales";
import type {PageText} from "@/lib/site-content/model";
import {slotsFor,type ShowcasePage,type ShowcaseSlot} from "@/lib/site-content/showcase";
import {hrefFor} from "@/lib/routes";
import {getDictionary} from "@/lib/i18n";
import styles from "./showcase-page.module.css";

const copy={
 bg:{explore:"Разгледайте",service:"Заяви сервиз",transport:"Заяви транспорт",projects:"Запитване за проект",sections:"Съдържание на страницата",mobile:"Мобилен сервиз"},
 en:{explore:"Explore",service:"Request service",transport:"Request transport",projects:"Project enquiry",sections:"On this page",mobile:"Mobile service"},
 el:{explore:"Εξερευνήστε",service:"Αίτημα σέρβις",transport:"Αίτημα μεταφοράς",projects:"Αίτημα έργου",sections:"Σε αυτή τη σελίδα",mobile:"Κινητό σέρβις"},
 sr:{explore:"Istražite",service:"Zatraži servis",transport:"Zatraži transport",projects:"Upit za projekat",sections:"Na ovoj stranici",mobile:"Mobilni servis"}
} as const;

export function ShowcasePage({locale,page,content}:{locale:Locale;page:ShowcasePage;content:PageText}) {
 const t=copy[locale],dict=getDictionary(locale);
 const [photos,setPhotos]=useState<Partial<Record<ShowcaseSlot,boolean>>>({});
 const [failed,setFailed]=useState<Partial<Record<ShowcaseSlot,boolean>>>({});
 const slots=slotsFor(page);
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/public-showcase-photos?page="+page,{signal:controller.signal,cache:"no-store"})
   .then(r=>r.ok?r.json():{}).then(setPhotos).catch(()=>{});
  return ()=>controller.abort();
 },[page]);
 const photo=(slot:ShowcaseSlot,alt:string,hero=false)=>photos[slot]&&!failed[slot]?
  <div className={hero?styles.heroPhoto:styles.cardPhoto}>
   <Image src={"/api/public-showcase-photos?page="+page+"&slot="+slot} alt={alt} fill unoptimized
    sizes={hero?"(max-width: 850px) 100vw, 45vw":"(max-width: 800px) 100vw, 33vw"}
    onError={()=>setFailed(old=>({...old,[slot]:true}))}/>
  </div>:null;
 return <div className={styles.layout}>
  <header className={styles.hero}>
   <div className={styles.intro}>
    <p className={styles.kicker}>STAIGER BG</p>
    <h1>{content.title}</h1>
    <p className={styles.lead}>{content.lead}</p>
    <div className={styles.actions}>
     <Link className="button button--primary" href={hrefFor(locale,"/contacts")}>{t[page]} →</Link>
     {page==="service"&&<Link className="button button--secondary" href={hrefFor(locale,"/service/mobile")}>{t.mobile}</Link>}
    </div>
   </div>
   {photo(slots[0],content.title,true)}
  </header>
  <nav className={styles.jump} aria-label={t.sections}>
   <span>{t.explore}</span>
   {content.sections.map((section,i)=><a key={i} href={"#"+page+"-section-"+i}>{section.heading} ↓</a>)}
  </nav>
  <div className={styles.cards}>
   {content.sections.map((section,i)=><article key={i} id={page+"-section-"+i} className={styles.card}>
    {photo(slots[i+1],section.heading)}
    <div className={styles.cardBody}>
     <span className={styles.number} aria-hidden="true">{String(i+1).padStart(2,"0")}</span>
     <h2>{section.heading}</h2><p>{section.body}</p>
    </div>
   </article>)}
  </div>
  <div className={styles.footer}>
   <Link className="text-link" href={hrefFor(locale,"/contacts")}>{dict.actions.contact} →</Link>
  </div>
 </div>;
}
