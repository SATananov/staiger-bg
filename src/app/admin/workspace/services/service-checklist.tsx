"use client";
import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import {useState} from "react";
import {serviceChecks,type ServiceCheck} from "./service-checklist-catalog";
import ui from "./service.module.css";

export function ServiceChecklist({initial=[],locked=false}:{initial?:ServiceCheck[];locked?:boolean}){
 const [rows,setRows]=useState<ServiceCheck[]>(initial);
 const [choice,setChoice]=useState("");
 const [custom,setCustom]=useState("");
 const update=(i:number,patch:Partial<ServiceCheck>)=>setRows(r=>r.map((v,n)=>n===i?{...v,...patch}:v));
 const add=()=>{
  const label=choice==="custom"?custom.trim():serviceChecks[choice as keyof typeof serviceChecks];
  if(!label||rows.length>=50)return;
  setRows(r=>[...r,{key:choice,label,done:false,date:"",note:""}]);setChoice("");setCustom("");
 };
 return <section className={ui.card}><h2>Сервизен чек</h2>
  <p className={ui.muted}>Добавете дейностите по заявката. След изпълнение отбележете проверката и датата.</p>
  <input type="hidden" name="checklist" value={JSON.stringify(rows)}/>
  {!locked&&<div className={ui.toolbar}>
   <label className={ui.field}>Дейност<select value={choice} onChange={e=>setChoice(e.target.value)}>
    <option value="">Изберете дейност</option>
    {Object.entries(serviceChecks).map(([k,v])=><option key={k} value={k} disabled={rows.some(r=>r.key===k)}>{v}</option>)}
    <option value="custom">Друга дейност</option></select></label>
   {choice==="custom"&&<label className={ui.field}>Описание<input value={custom} maxLength={160} onChange={e=>setCustom(e.target.value)}/></label>}
   <button type="button" className={ui.secondary} disabled={!choice||(choice==="custom"&&!custom.trim())||rows.length>=50} onClick={add}>+ Добави дейност</button>
  </div>}
  {rows.map((r,i)=><div className={ui.card} key={i}>
   <label><input type="checkbox" checked={r.done} disabled={locked} onChange={e=>update(i,{done:e.target.checked})}/> {r.label}</label>
   <div className={ui.grid}>
    <label className={ui.field}>Дата на изпълнение<BulgarianDateInput required={r.done} value={r.date} disabled={locked} onChange={e=>update(i,{date:e.target.value})}/></label>
    <label className={ui.field}>Резултат / бележка<input value={r.note} maxLength={500} disabled={locked} onChange={e=>update(i,{note:e.target.value})}/></label>
   </div>
   {!locked&&<button type="button" className={ui.secondary} onClick={()=>setRows(r=>r.filter((_,n)=>n!==i))}>Премахни</button>}
  </div>)}
 </section>;
}
