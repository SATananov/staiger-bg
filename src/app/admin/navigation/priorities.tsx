"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import {NavIcon,navIconFor} from "./icons";
import ui from "./priorities.module.css";

type Item={href:string;label:string;count:number|null};
const permitted=new Set(["/admin/workspace/rental-requests","/admin/workspace/services/requests","/admin/workspace/photo-intake"]);
const labels={
 bg:{title:"За обработка",empty:"Няма нови заявки",error:"Броят временно е недостъпен",loading:"Зареждане…",rent:"Заявки за наем",service:"Сервизни заявки",photo:"Преглед на предложения"},
 en:{title:"To process",empty:"No new requests",error:"Counts temporarily unavailable",loading:"Loading…",rent:"Rental requests",service:"Service requests",photo:"Photo review"},
 el:{title:"Προς επεξεργασία",empty:"Δεν υπάρχουν νέα αιτήματα",error:"Οι μετρήσεις δεν είναι διαθέσιμες",loading:"Φόρτωση…",rent:"Αιτήματα ενοικίασης",service:"Αιτήματα σέρβις",photo:"Έλεγχος φωτογραφιών"},
 sr:{title:"Za obradu",empty:"Nema novih zahteva",error:"Brojevi trenutno nisu dostupni",loading:"Učitavanje…",rent:"Zahtevi za najam",service:"Servisni zahtevi",photo:"Pregled fotografija"}
};
export function NavigationPriorities({pathname,allowedPaths}:{pathname:string;allowedPaths:string}){
 const {locale}=useAdminLocale(),c=labels[locale];
 const allowed=allowedPaths.split("|").filter(p=>permitted.has(p));
 const enabled=allowed.length>0;
 const [state,setState]=useState<{items:Item[];available:boolean}|null>(null);
 useEffect(()=>{
  if(!enabled)return;
  let alive=true;
  const controller=new AbortController();
  async function load(){
   try{
    const response=await fetch("/api/admin/navigation-priorities",{cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error("unavailable");
    const data=await response.json();
    if(alive)setState({items:Array.isArray(data.items)?data.items:[],available:data.available===true});
   }catch{if(alive)setState({items:[],available:false});}
  }
  void load();
  const timer=window.setInterval(()=>{if(!document.hidden)void load();},90000);
  return ()=>{alive=false;controller.abort();window.clearInterval(timer);};
 },[enabled,pathname]);
 if(!enabled)return null;
 const items=(state?.items??[]).filter(i=>allowed.includes(i.href)&&(i.href==="/admin/workspace/photo-intake"||(typeof i.count==="number"&&Number.isSafeInteger(i.count)&&i.count>0)));
 return <section className={ui.section} aria-label={c.title}>
  <h2><span className={ui.dot} aria-hidden="true"/>{c.title}</h2>
  {!state?<p>{c.loading}</p>:<>
   {items.map(i=><Link key={i.href} data-kind={i.count===null?"shortcut":"task"} href={i.href} prefetch={false} aria-current={pathname===i.href?"page":undefined}>
    <NavIcon name={navIconFor(i.href)}/><span>{i.href.includes("photo-intake")?c.photo:i.href.includes("rental-requests")?c.rent:c.service}</span>{i.count!==null&&<b>{i.count}</b>}
   </Link>)}
   {!state.available&&<p>{c.error}</p>}
   {state.available&&items.length===0&&<p>{c.empty}</p>}
  </>}
 </section>;
}
