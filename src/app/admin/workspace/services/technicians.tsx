"use client";
import {useState} from "react";
import {SHIFT_CODES,shiftWords} from "@/app/admin/workspace/client-quotes/document-shifts";
import type {Person,Technician} from "./model";
import ui from "./service.module.css";
type Row=Omit<Technician,"name"|"title"> & {key:number};
export function Technicians({people,initial,plannedStart,plannedEnd,locked=false}:{people:Person[];initial:Technician[];plannedStart:string;plannedEnd:string;locked?:boolean}){
 const [rows,setRows]=useState<Row[]>(()=>initial.map((t,i)=>({...t,key:i})));
 const [next,setNext]=useState(initial.length);
 const change=(key:number,patch:Partial<Row>)=>setRows(old=>old.map(r=>r.key===key?{...r,...patch}:r));
 return <section className={ui.card}>
  <h2>Екип и смени</h2><p>Добавете водещ техник и останалите участници. Периодът може да се зададе отделно за всеки.</p>
  {!locked&&<input type="hidden" name="technicians" value={JSON.stringify(rows.map(({id,role,note,shift,start,end})=>({id,role,note,shift,start,end})))}/>}
  {rows.map(r=><div className={ui.staffRow} key={r.key}><div className={ui.grid}>
   <label className={ui.field}>Техник<select required disabled={locked} value={r.id} onChange={e=>change(r.key,{id:e.target.value})}>
    <option value="">Изберете служител</option>
    {r.id&&!people.some(p=>p.id===r.id)&&<option value={r.id}>{initial.find(p=>p.id===r.id)?.name??"Запазен служител"}</option>}
    {people.map(p=><option key={p.id} value={p.id}>{p.name}{p.title?" · "+p.title:""}</option>)}
   </select></label>
   <label className={ui.field}>Роля<select disabled={locked} value={r.role} onChange={e=>change(r.key,{role:e.target.value as Row["role"]})}>
    <option value="lead">Водещ техник</option><option value="technician">Техник</option></select></label>
   <label className={ui.field}>От<input type="datetime-local" disabled={locked} value={r.start} onChange={e=>change(r.key,{start:e.target.value})}/></label>
   <label className={ui.field}>До<input type="datetime-local" disabled={locked} value={r.end} onChange={e=>change(r.key,{end:e.target.value})}/></label>
   <label className={ui.field}>Смяна<select disabled={locked} value={r.shift} onChange={e=>change(r.key,{shift:e.target.value})}>
    <option value="">Без избор</option>{SHIFT_CODES.map(c=><option key={c} value={c}>{shiftWords("bg")[c]}</option>)}</select></label>
   <label className={ui.field}>Бележка<input disabled={locked} maxLength={80} value={r.note} onChange={e=>change(r.key,{note:e.target.value})}/></label>
  </div>{!locked&&<div className={ui.actions}><button type="button" className={ui.secondary} onClick={()=>change(r.key,{start:plannedStart,end:plannedEnd})}>Период на поръчката</button>
   <button type="button" className={ui.secondary} onClick={()=>setRows(old=>old.filter(x=>x.key!==r.key))}>Премахни</button></div>}</div>)}
  {!locked&&rows.length<30&&<button type="button" className={ui.secondary} onClick={()=>{setRows(old=>[...old,{key:next,id:"",role:rows.length?"technician":"lead",start:plannedStart,end:plannedEnd,shift:"",note:""}]);setNext(n=>n+1);}}>+ Добави техник</button>}
 </section>;
}
