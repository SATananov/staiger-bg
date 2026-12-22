"use client";
import {useState} from "react";
import type {Locale} from "@/config/locales";
import type {RentalKind} from "@/lib/admin/rental-documents";
import {rolesFor,roleLabel,type AssignmentRole,type DirectoryPerson,type DocumentAssignment} from "./document-staff";
import ui from "./[quoteId]/documents/[documentId]/editor.module.css";

const words={
 bg:{title:"Отговорни служители",add:"Добави служител",role:"Длъжност в документа",person:"Служител",choose:"Изберете служител",remove:"Премахни",start:"От",end:"До",shift:"Смяна / бележка",hint:"Изберете реално отговорните лица. Може да добавите няколко оператори.",empty:"Няма избрани служители.",unavailable:"Запазен служител"},
 en:{title:"Responsible staff",add:"Add staff member",role:"Document role",person:"Staff member",choose:"Select staff",remove:"Remove",start:"From",end:"To",shift:"Shift / note",hint:"Select responsible staff. Multiple operators can be added.",empty:"No staff selected.",unavailable:"Saved employee"},
 el:{title:"Υπεύθυνοι",add:"Προσθήκη υπαλλήλου",role:"Ρόλος εγγράφου",person:"Υπάλληλος",choose:"Επιλέξτε υπάλληλο",remove:"Αφαίρεση",start:"Από",end:"Έως",shift:"Βάρδια / σημείωση",hint:"Επιλέξτε υπεύθυνους. Επιτρέπονται πολλοί χειριστές.",empty:"Δεν επιλέχθηκαν υπάλληλοι.",unavailable:"Αποθηκευμένος υπάλληλος"},
 sr:{title:"Odgovorni zaposleni",add:"Dodaj zaposlenog",role:"Uloga u dokumentu",person:"Zaposleni",choose:"Izaberite zaposlenog",remove:"Ukloni",start:"Od",end:"Do",shift:"Smena / beleška",hint:"Izaberite odgovorne zaposlene. Moguće je dodati više operatera.",empty:"Nema izabranih zaposlenih.",unavailable:"Sačuvani zaposleni"}
};
type Row={key:number;role:AssignmentRole;id:string;start:string;end:string;shift:string};
export function DocumentStaffFields({kind,locale,directory,initial,currentUser,readOnly=false}:{
 kind:RentalKind;locale:Locale;directory:DirectoryPerson[];initial:DocumentAssignment[];currentUser:string;readOnly?:boolean
}){
 const w=words[locale],roles=rolesFor(kind);
 const [rows,setRows]=useState<Row[]>(()=>initial.map((a,i)=>({...a,key:i})));
 const [next,setNext]=useState(initial.length);
 const update=(key:number,patch:Partial<Row>)=>setRows(old=>old.map(r=>r.key===key?{...r,...patch}:r));
 const add=()=>{setRows(old=>[...old,{key:next,role:roles[0],id:roles[0]==="prepared"&&directory.some(p=>p.id===currentUser)?currentUser:"",start:"",end:"",shift:""}]);setNext(n=>n+1);};
 return <section className={ui.panel}>
  <h2>{w.title}</h2><p>{w.hint}</p>
  {!readOnly&&<input type="hidden" name="assignments" value={JSON.stringify(rows.map(({role,id,start,end,shift})=>({role,id,start,end,shift})))}/>}
  {!rows.length&&<p>{w.empty}</p>}
  {rows.map(r=><div className={ui.staffRow} key={r.key}>
   <div className={ui.grid}>
    <label className={ui.field}><span>{w.role}</span><select disabled={readOnly} value={r.role} onChange={e=>update(r.key,{role:e.target.value as AssignmentRole})}>
     {[...new Set([...roles,r.role])].map(role=><option key={role} value={role}>{roleLabel(role,locale)}</option>)}
    </select></label>
    <label className={ui.field}><span>{w.person}</span><select required disabled={readOnly} value={r.id} onChange={e=>update(r.key,{id:e.target.value})}>
     <option value="">{w.choose}</option>
     {!directory.some(p=>p.id===r.id)&&r.id&&<option value={r.id}>{initial.find(a=>a.id===r.id)?.name||w.unavailable}</option>}
     {directory.map(p=><option key={p.id} value={p.id}>{p.name}{p.title?" · "+p.title:""}</option>)}
    </select></label>
    {r.role==="operator"&&<>
     <label className={ui.field}><span>{w.start}</span><input type="datetime-local" disabled={readOnly} value={r.start} onChange={e=>update(r.key,{start:e.target.value})}/></label>
     <label className={ui.field}><span>{w.end}</span><input type="datetime-local" disabled={readOnly} value={r.end} onChange={e=>update(r.key,{end:e.target.value})}/></label>
     <label className={ui.field}><span>{w.shift}</span><input maxLength={80} disabled={readOnly} value={r.shift} onChange={e=>update(r.key,{shift:e.target.value})}/></label>
    </>}
   </div>
   {!readOnly&&<button type="button" className={ui.secondary} onClick={()=>setRows(old=>old.filter(x=>x.key!==r.key))}>{w.remove}</button>}
  </div>)}
  {!readOnly&&rows.length<100&&<button type="button" className={ui.secondary} onClick={add}>+ {w.add}</button>}
 </section>;
}
