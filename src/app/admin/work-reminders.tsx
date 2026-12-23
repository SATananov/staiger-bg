"use client";
import Link from "next/link";
import {useEffect,useRef,useState} from "react";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import {parseWorkSummary,summaryCount,type WorkSummary} from "@/lib/admin/work-summary";
import styles from "./work-reminders.module.css";
import {useCalendarReminders,CalendarReminderItems} from "./calendar-reminders";

const labels={
 bg:{title:"Известия",invites:"Чакащи покани",documents:"Документи за обработка",all:"Виж всички известия",empty:"Няма чакащи задачи",error:"Известията временно са недостъпни."},
 en:{title:"Notifications",invites:"Pending invitations",documents:"Documents to process",all:"View all notifications",empty:"No pending tasks",error:"Notifications are temporarily unavailable."},
 el:{title:"Ειδοποιήσεις",invites:"Εκκρεμείς προσκλήσεις",documents:"Έγγραφα προς επεξεργασία",all:"Όλες οι ειδοποιήσεις",empty:"Δεν υπάρχουν εκκρεμότητες",error:"Οι ειδοποιήσεις δεν είναι διαθέσιμες."},
 sr:{title:"Obaveštenja",invites:"Pozivi na čekanju",documents:"Dokumenti za obradu",all:"Sva obaveštenja",empty:"Nema zadataka na čekanju",error:"Obaveštenja trenutno nisu dostupna."}
};

const serviceLabels={bg:"Сервизни заявки",en:"Service requests",el:"Αιτήματα σέρβις",sr:"Servisni zahtevi"};
type ServiceNotice={count:number;recent:{id:string;number:number}[]};
function useServiceRequestCount(){
 const [notice,setNotice]=useState<ServiceNotice|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  let pending=false;
  async function poll(){
   if(document.visibilityState!=="visible"||pending)return;
   pending=true;
   try{
    const response=await fetch("/api/admin/service-requests",{cache:"no-store",signal:controller.signal});
    const body=response.ok?await response.json() as ServiceNotice:null;
    if(!controller.signal.aborted)setNotice(body&&Number.isSafeInteger(body.count)&&body.count>=0&&Array.isArray(body.recent)?body:null);
   }catch{if(!controller.signal.aborted)setNotice(null);}
   finally{pending=false;}
  }
  void poll();
  const timer=window.setInterval(poll,15000);
  document.addEventListener("visibilitychange",poll);
  window.addEventListener("focus",poll);
  return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",poll);window.removeEventListener("focus",poll);};
 },[]);
 return notice;
}

const rentalLabels={bg:"Запитвания за наем",en:"Rental enquiries",el:"Αιτήματα ενοικίασης",sr:"Upiti za najam"};
function useRentalRequestCount(){
 const [count,setCount]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();let pending=false;
  async function poll(){
   if(document.visibilityState!=="visible"||pending)return;
   pending=true;
   try{
    const response=await fetch("/api/admin/rental-requests",{cache:"no-store",signal:controller.signal});
    const body=response.ok?await response.json():null;
    if(!controller.signal.aborted)setCount(Number.isSafeInteger(body?.count)&&body.count>=0?body.count:0);
   }catch{if(!controller.signal.aborted)setCount(0);}finally{pending=false;}
  }
  void poll();const timer=window.setInterval(poll,15000);
  document.addEventListener("visibilitychange",poll);window.addEventListener("focus",poll);
  return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",poll);window.removeEventListener("focus",poll);};
 },[]);
 return count;
}

export function WorkReminders({showCount=true}:{showCount?:boolean}) {
 const {locale}=useAdminLocale();
 const c=labels[locale];
 const [summary,setSummary]=useState<WorkSummary|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  let pending=false;
  async function poll(){
   if(document.visibilityState!=="visible"||pending)return;
   pending=true;
   try {
    const response=await fetch("/api/admin/work-summary",{cache:"no-store",signal:controller.signal});
    const data=response.ok?parseWorkSummary(await response.json()):null;
    if(!controller.signal.aborted)setSummary(data);
   }catch{
    if(!controller.signal.aborted)setSummary(null);
   }finally{pending=false;}
  }
  void poll();
  const timer=window.setInterval(poll,60000);
  document.addEventListener("visibilitychange",poll);
  return ()=>{
   controller.abort();
   window.clearInterval(timer);
   document.removeEventListener("visibilitychange",poll);
  };
 },[]);
 const menuRef=useRef<HTMLDetailsElement>(null);

 useEffect(()=>{
  const menu=menuRef.current;
  if(!menu)return;

  function outside(event:PointerEvent){
   if(event.target instanceof Node && !menu?.contains(event.target)){
    if(menu)menu.open=false;
   }
  }

  function escape(event:KeyboardEvent){
   if(event.key==="Escape" && menu?.open){
    menu.open=false;
    menu.querySelector("summary")?.focus();
   }
  }

  document.addEventListener("pointerdown",outside);
  document.addEventListener("keydown",escape);
  return ()=>{
   document.removeEventListener("pointerdown",outside);
   document.removeEventListener("keydown",escape);
  };
 },[]);
 const serviceNotice=useServiceRequestCount();
 const serviceCount=serviceNotice?.count??0;
 const rentalCount=useRentalRequestCount();
 const calendarItems=useCalendarReminders();
 const count=(summary?summaryCount(summary):0)+calendarItems.length+(serviceCount??0)+rentalCount;
 return <details ref={menuRef} className={styles.root}>
  <summary className={styles.trigger}>
   <span>{c.title}</span>
   {showCount&&count>0&&<strong className={styles.count}>{count>99?"99+":count}</strong>}
  </summary>
  <div className={styles.panel}>
   <h2>{c.title}</h2>
   <CalendarReminderItems items={calendarItems}/>
   {rentalCount>0&&<Link href="/admin/workspace/rental-requests" className={styles.item} onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}>
    <span>{rentalLabels[locale]}</span><strong>{rentalCount}</strong></Link>}
   {serviceCount>0&&<Link href="/admin/workspace/services/requests" className={styles.item} onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}>
    <span>{serviceLabels[locale]}</span><strong>{serviceCount}</strong>
   </Link>}
   {serviceNotice?.recent.map(item=><Link key={item.id} href={"/admin/workspace/services/requests?id="+item.id} className={styles.item} onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}>
    <span>{"SRQ-"+String(item.number).padStart(6,"0")}</span><span>→</span>
   </Link>)}
   {!summary&&<p>{c.error}</p>}
   {summary&&count===0&&<p>{summary.pendingInvites===null&&summary.openDocuments===null?c.error:c.empty}</p>}
   {summary?.pendingInvites!=null&&summary.pendingInvites>0&&
    <Link href="/admin/staff?tab=invites" className={styles.item} onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}>
     <span>{c.invites}</span><strong>{summary.pendingInvites}</strong>
    </Link>}
   {summary?.openDocuments!=null&&summary.openDocuments>0&&
    <Link href="/admin/workspace/register" className={styles.item} onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}>
     <span>{c.documents}</span><strong>{summary.openDocuments}</strong>
    </Link>}
   <Link href="/admin/notifications" className={styles.all} onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}>{c.all} →</Link>
  </div>
 </details>;
}