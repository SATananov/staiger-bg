"use client";
import layoutStyles from "./company-about-sections.module.css";
import Image from "next/image";
import {useEffect,useState} from "react";
import type {Locale} from "@/config/locales";
import type {PageText} from "@/lib/site-content/model";
import {photoSlots,photoLabels} from "@/lib/site-content/photo-slots";
import styles from "./showcase-page.module.css";

export function AboutCards({locale,sections}:{locale:Locale;sections:PageText["sections"]}) {
 const [available,setAvailable]=useState<Record<string,boolean>>({});
 const [failed,setFailed]=useState<Record<string,boolean>>({});
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/public-about-photos",{signal:controller.signal,cache:"no-store"})
   .then(r=>r.ok?r.json():{}).then(setAvailable).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 return <div className={sections.length===7?layoutStyles.sections:styles.cards}>{sections.map((section,i)=>{
  const slot=photoSlots[sections.length===7?i-1:i];
  return <article key={i} className={styles.card} id={"about-section-"+i}>
   {slot&&available[slot]&&!failed[slot]&&<div className={styles.cardPhoto}>
    <Image src={"/api/public-about-photos?slot="+slot} alt={photoLabels[locale][slot]} fill unoptimized
     sizes="(max-width: 800px) 100vw, 33vw" onError={()=>setFailed(old=>({...old,[slot]:true}))}/>
   </div>}
   <div className={styles.cardBody}>
    <span className={styles.number} aria-hidden="true">{String(i+1).padStart(2,"0")}</span>
    <h2>{section.heading}</h2><p>{section.body}</p>
   </div>
  </article>;
 })}</div>;
}
