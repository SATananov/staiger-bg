"use client";
import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import {useState} from "react";
import {serviceChecks,type ServiceCheck} from "./service-checklist-catalog";
import type {Person} from "./model";
import ui from "./service.module.css";

export function AssignedServiceChecklist({initial,people,locked=false}:{initial:ServiceCheck[];people:Person[];locked?:boolean}){
 const [rows,setRows]=useState(initial);
 const [choice,setChoice]=useState("");
 const [custom,setCustom]=useState("");
 const update=(i:number,patch:Partial<ServiceCheck>)=>setRows(old=>old.map((r,n)=>n===i?{...r,...patch}:r));
 function add(){
  const label=choice==="custom"?custom.trim():serviceChecks[choice as keyof typeof serviceChecks];
  if(!label||rows.length>=50)return;
  setRows(old=>[...old,{key:choice,label,done:false,date:"",note:"",technician_id:"",technician_name:""}]);
  setChoice("");setCustom("");
 }
 return <section className={ui.card}>
  <h2>Проверки и извършени дейности</h2>
  <p>Изберете изпълнител от екипа на поръчката. Първо запазете добавените техници, после въведете датата и резултата.</p>
  {!locked&&<input type="hidden" name="checklist" value={JSON.stringify(rows)}/>}
  {!locked&&<div className={ui.toolbar}>
   <label className={ui.field}>Дейност<select value={choice} onChange={e=>setChoice(e.target.value)}>
    <option value="">Изберете дейност</option>
    {Object.entries(serviceChecks).map(([k,v])=><option key={k} value={k} disabled={rows.some(r=>r.key===k)}>{v}</option>)}
    <option value="custom">Друга дейност</option>
   </select></label>
   {choice==="custom"&&<label className={ui.field}>Описание<input value={custom} maxLength={160} onChange={e=>setCustom(e.target.value)}/></label>}
   <button type="button" className={ui.secondary} disabled={!choice||(choice==="custom"&&!custom.trim())||rows.length>=50} onClick={add}>+ Добави дейност</button>
  </div>}
  {rows.map((r,i)=><div className={ui.staffRow} key={i}>
   <strong>{i+1}. {r.label}</strong>
   <div className={ui.grid}>
    <label className={ui.field}>Сервизен служител<select disabled={locked} value={r.technician_id??""} onChange={e=>{
     const person=people.find(p=>p.id===e.target.value);
     update(i,{technician_id:e.target.value,technician_name:person?.name??""});
    }}>
     <option value="">Изберете служител</option>
     {r.technician_id&&!people.some(p=>p.id===r.technician_id)&&<option value={r.technician_id}>{r.technician_name||"Запазен служител"}</option>}
     {people.map(p=><option key={p.id} value={p.id}>{p.name}{p.title?" · "+p.title:""}</option>)}
    </select></label>
    <label className={ui.field}>Дата на изпълнение<BulgarianDateInput disabled={locked} required={r.done} value={r.date} onChange={e=>update(i,{date:e.target.value})}/></label>
    <label className={ui.field}>Резултат / бележка<input disabled={locked} maxLength={500} value={r.note} onChange={e=>update(i,{note:e.target.value})}/></label>
    <label><input type="checkbox" disabled={locked} checked={r.done} onChange={e=>update(i,{done:e.target.checked})}/> Изпълнено</label>
   </div>
   {!locked&&<div className={ui.actions}><button type="button" className={ui.secondary} onClick={()=>setRows(old=>old.filter((_,n)=>n!==i))}>Премахни</button></div>}
  </div>)}
  {!rows.length&&<p>Все още няма добавени дейности.</p>}
 </section>;
}