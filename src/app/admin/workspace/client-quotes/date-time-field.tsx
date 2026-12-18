"use client";
import {useEffect,useRef,useState} from "react";
import type {Locale} from "@/config/locales";
import styles from "@/app/admin/admin.module.css";
import calendar from "./date-time-field.module.css";

const locales={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as const;
const labels={
 bg:{choose:"Избери дата и час",previous:"Предишен месец",next:"Следващ месец",hour:"Час",minute:"Минута",today:"Днес",clear:"Изчисти",cancel:"Отказ",apply:"Приложи",calendar:"Календар"},
 en:{choose:"Choose date and time",previous:"Previous month",next:"Next month",hour:"Hour",minute:"Minute",today:"Today",clear:"Clear",cancel:"Cancel",apply:"Apply",calendar:"Calendar"},
 el:{choose:"Επιλογή ημερομηνίας και ώρας",previous:"Προηγούμενος μήνας",next:"Επόμενος μήνας",hour:"Ώρα",minute:"Λεπτό",today:"Σήμερα",clear:"Καθαρισμός",cancel:"Ακύρωση",apply:"Εφαρμογή",calendar:"Ημερολόγιο"},
 sr:{choose:"Izaberi datum i vreme",previous:"Prethodni mesec",next:"Sledeći mesec",hour:"Sat",minute:"Minut",today:"Danas",clear:"Očisti",cancel:"Otkaži",apply:"Primeni",calendar:"Kalendar"}
};
const pad=(n:number)=>String(n).padStart(2,"0");
const dayKey=(d:Date)=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
function localDate(s:string){
 const [y,m,d]=s.split("-").map(Number);
 return new Date(y,m-1,d);
}
export function DateTimeField({name,label,locale,initial,dateOnly=false}:{name:string;label:string;locale:Locale;initial:string;dateOnly?:boolean}){
 const w=labels[locale]??labels.bg,lang=locales[locale]??locales.bg;
 const dialog=useRef<HTMLDialogElement>(null),input=useRef<HTMLInputElement>(null);
 const [value,setValue]=useState(initial);
 const [day,setDay]=useState("");
 const [month,setMonth]=useState(()=>new Date(new Date().getFullYear(),new Date().getMonth(),1));
 const [hour,setHour]=useState("09"),[minute,setMinute]=useState("00");
 const last=useRef(initial);
 useEffect(()=>{
  if(last.current===value)return;
  last.current=value;
  input.current?.dispatchEvent(new Event("input",{bubbles:true}));
  input.current?.dispatchEvent(new Event("change",{bubbles:true}));
 },[value]);
 function open(){
  const now=new Date(),date=value?localDate(value.slice(0,10)):now;
  setDay(value?value.slice(0,10):dayKey(now));
  setMonth(new Date(date.getFullYear(),date.getMonth(),1));
  setHour(value?value.slice(11,13):pad(now.getHours()));
  setMinute(value?value.slice(14,16):pad(now.getMinutes()));
  dialog.current?.showModal();
 }
 function move(delta:number){setMonth(new Date(month.getFullYear(),month.getMonth()+delta,1));}
 function today(){
  const d=new Date();setDay(dayKey(d));setMonth(new Date(d.getFullYear(),d.getMonth(),1));
 }
 const first=(month.getDay()+6)%7;
 const count=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const weekdays=Array.from({length:7},(_,i)=>new Intl.DateTimeFormat(lang,{weekday:"short",timeZone:"UTC"}).format(new Date(Date.UTC(2024,0,1+i))));
 const datePrompt=({bg:"Избери дата",en:"Choose date",el:"Επιλογή ημερομηνίας",sr:"Izaberi datum"} as const)[locale];
 const display=value?dateOnly?new Intl.DateTimeFormat(lang,{day:"2-digit",month:"2-digit",year:"numeric"}).format(localDate(value.slice(0,10))):
  new Intl.DateTimeFormat(lang,{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(value)):dateOnly?datePrompt:w.choose;
 return <div className={styles.field}>
  <span id={name+"-label"}>{label}</span>
  <input ref={input} type="hidden" name={name} value={value}/>
  <button type="button" className={calendar.trigger} aria-labelledby={name+"-label "+name+"-value"} aria-haspopup="dialog" onClick={open}>
   <span id={name+"-value"}>{display}</span><span aria-hidden="true">▦</span>
  </button>
  <dialog ref={dialog} className={calendar.dialog} aria-label={label+" · "+w.calendar}>
   <div className={calendar.heading}>
    <button type="button" aria-label={w.previous} onClick={()=>move(-1)}>‹</button>
    <strong aria-live="polite">{new Intl.DateTimeFormat(lang,{month:"long",year:"numeric"}).format(month)}</strong>
    <button type="button" aria-label={w.next} onClick={()=>move(1)}>›</button>
   </div>
   <div className={calendar.grid}>
    {weekdays.map((d,i)=><span className={calendar.weekday} key={"w"+i}>{d}</span>)}
    {Array.from({length:first},(_,i)=><span key={"empty"+i}/>)}
    {Array.from({length:count},(_,i)=>{
     const key=dayKey(new Date(month.getFullYear(),month.getMonth(),i+1));
     return <button type="button" key={key} aria-pressed={day===key} onClick={()=>setDay(key)}>{i+1}</button>;
    })}
   </div>
   {!dateOnly&&<div className={calendar.time}>
    <label>{w.hour}<select value={hour} onChange={e=>setHour(e.target.value)}>{Array.from({length:24},(_,i)=><option key={i} value={pad(i)}>{pad(i)}</option>)}</select></label>
    <span aria-hidden="true">:</span>
    <label>{w.minute}<select value={minute} onChange={e=>setMinute(e.target.value)}>{Array.from({length:60},(_,i)=><option key={i} value={pad(i)}>{pad(i)}</option>)}</select></label>
   </div>}
   <div className={calendar.actions}>
    <button type="button" onClick={today}>{w.today}</button>
    <button type="button" onClick={()=>{setValue("");dialog.current?.close();}}>{w.clear}</button>
    <button type="button" onClick={()=>dialog.current?.close()}>{w.cancel}</button>
    <button type="button" className={calendar.apply} disabled={!day} onClick={()=>{setValue(dateOnly?day:day+"T"+hour+":"+minute);dialog.current?.close();}}>{w.apply}</button>
   </div>
  </dialog>
 </div>;
}
