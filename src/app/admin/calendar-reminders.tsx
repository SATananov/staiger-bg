"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import styles from "./work-reminders.module.css";

type Reminder={key:string;kind:string;code:string;date:string;machineId:string};
const words={
 bg:{title:"Календар",overdue:"Проверка за просрочено връщане",returnToday:"Очаквано връщане днес",returnTomorrow:"Предстоящо връщане",reservation:"Предстояща резервация",repairEnd:"Планиран край на ремонт"},
 en:{title:"Calendar",overdue:"Check overdue return",returnToday:"Return expected today",returnTomorrow:"Upcoming return",reservation:"Upcoming reservation",repairEnd:"Scheduled repair end"},
 el:{title:"Ημερολόγιο",overdue:"Έλεγχος εκπρόθεσμης επιστροφής",returnToday:"Επιστροφή σήμερα",returnTomorrow:"Προσεχής επιστροφή",reservation:"Επερχόμενη κράτηση",repairEnd:"Προγραμματισμένο τέλος επισκευής"},
 sr:{title:"Kalendar",overdue:"Provera zakasnelog vraćanja",returnToday:"Povratak danas",returnTomorrow:"Predstojeći povratak",reservation:"Predstojeća rezervacija",repairEnd:"Planirani kraj popravke"}
};
export function useCalendarReminders(){
 const [items,setItems]=useState<Reminder[]>([]);
 useEffect(()=>{
  const controller=new AbortController();
  let pending=false;
  async function poll(){
   if(document.visibilityState!=="visible"||pending)return;
   pending=true;
   try{
    const response=await fetch("/api/admin/calendar-reminders",{cache:"no-store",signal:controller.signal});
    const data=response.ok?await response.json():null;
    if(!controller.signal.aborted)setItems(Array.isArray(data?.items)?data.items:[]);
   }catch{
    if(!controller.signal.aborted)setItems([]);
   }finally{pending=false;}
  }
  void poll();
  const timer=window.setInterval(poll,60000);
  document.addEventListener("visibilitychange",poll);
  return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",poll);};
 },[]);
 return items;
}
export function CalendarReminderItems({items}:{items:Reminder[]}){
 const {locale}=useAdminLocale();
 const c=words[locale];
 if(!items.length)return null;
 return <section aria-label={c.title}>
  <h3>{c.title}</h3>
  {items.map(item=><Link key={item.key}
   href={"/admin/workspace/machines/"+encodeURIComponent(item.machineId)}
   className={styles.item}
   onClick={e=>e.currentTarget.closest("details")?.removeAttribute("open")}>
   <span>{c[item.kind as keyof typeof c]??item.kind}<br/><small>{item.code} · {item.date}</small></span>
  </Link>)}
 </section>;
}