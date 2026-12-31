"use client";
import { HolidayCelebration } from "./holiday-celebration";
import {useEffect,useState,useSyncExternalStore} from "react";
import {usePathname} from "next/navigation";
import type {Locale} from "@/config/locales";
import {holidayIsActive,sofiaDay,type HolidayConfig} from "@/lib/holiday/model";
import {Snowfall,WinterArt} from "./holiday-visual";
import styles from "./holiday.module.css";
const labels={
 bg:{off:"Изключи празничния поздрав",on:"Включи празничния поздрав",season:"Празничен поздрав",fire:""},
 en:{off:"Turn off seasonal greeting",on:"Turn on seasonal greeting",season:"Seasonal greetings",fire:""},
 el:{off:"Απενεργοποίηση εορταστικών ευχών",on:"Ενεργοποίηση εορταστικών ευχών",season:"Ευχές",fire:""},
 sr:{off:"Isključi praznične čestitke",on:"Uključi praznične čestitke",season:"Praznične čestitke",fire:""}
};
let memoryPreference="on";

function subscribePreference(callback:()=>void){
 window.addEventListener("storage",callback);
 window.addEventListener("staiger-holiday-change",callback);
 return ()=>{
  window.removeEventListener("storage",callback);
  window.removeEventListener("staiger-holiday-change",callback);
 };
}

function readPreference(){
 try{return localStorage.getItem("staiger-holiday-effects")??"on";}
 catch{return memoryPreference;}
}

function serverPreference(){return "pending";}
export function HolidayExperience({locale,config,initialDay,bannerOnly=false,restoreOnly=false}:{locale:Locale;config:HolidayConfig;initialDay:string;bannerOnly?:boolean;restoreOnly?:boolean}){
 const path=usePathname(),[day,setDay]=useState(initialDay);
 const preference=useSyncExternalStore(subscribePreference,readPreference,serverPreference);
 const ready=preference!=="pending";
 const muted=preference==="off";

 useEffect(()=>{
  const timer=window.setInterval(()=>setDay(sofiaDay(new Date())),60000);
  return ()=>window.clearInterval(timer);
 },[]);

 const toggle=()=>{
  memoryPreference=muted?"on":"off";
  try{localStorage.setItem("staiger-holiday-effects",memoryPreference);}catch{}
  window.dispatchEvent(new Event("staiger-holiday-change"));
 };
 if(!holidayIsActive(config,day))return null;
 const home=path===("/"+locale)||path===("/"+locale+"/");
 const fireworks=config.fireworks&&((day.slice(5)>="12-31")||(day.slice(5)<="01-02"));
 const t=labels[locale];
 if(restoreOnly) return ready&&muted?<button type="button" className={styles.restoreControl} data-holiday-restore="true" onClick={toggle} aria-label={t.on} title={t.on}>
   <span aria-hidden="true" className={styles.restoreIcon}>✦</span><span className={styles.restoreFull}>{t.on}</span>
   <span aria-hidden="true" className={styles.restoreShort}>{{bg:"Поздрав",en:"Greeting",el:"Ευχές",sr:"Čestitke"}[locale]}</span>
 </button>:null;
 return <>
 {!bannerOnly&&ready&&!muted&&config.snow&&<Snowfall/>}
 {bannerOnly&&home&&ready&&!muted&&<aside className={styles.banner} aria-label={t.season}>

 <div className={styles.bannerInner}>
 <div className={styles.bannerCopy}><strong>{config.greeting[locale]}</strong><p>{config.message[locale]}</p>{<button type="button" className={styles.mobileToggle} onClick={toggle} aria-pressed={!muted}>{muted?t.on:t.off}</button>}</div>
 <div className={styles.artWrap}><WinterArt santa={config.santa&&!muted}/>{fireworks&&!muted&&<HolidayCelebration/>}
 {fireworks&&!muted&&<svg className={styles.firework} viewBox="0 0 100 100" aria-hidden="true">
 {Array.from({length:16},(_,i)=><path key={i} d="M50 35L50 12" transform={"rotate("+i*22.5+" 50 50)"} stroke="#ffd98e" strokeWidth="2.5" strokeLinecap="round"/>)}
 <circle cx="50" cy="50" r="4" fill="#fff4c9"/></svg>}
 </div>
 </div></aside>}
 {!bannerOnly&&ready&&!home&&!muted&&<button type="button" className={styles.toggle} onClick={toggle} aria-pressed={!muted}>{muted?t.on:t.off}</button>}
 </>;
}
