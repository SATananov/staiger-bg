"use client";
import {useEffect,useRef,useState} from "react";
import {validPeriod,splitPeriod,periodIssue,type Period} from "./assignment-period";
import {SHIFT_CODES,shiftWords} from "./document-shifts";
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
const periodWords={
 bg:{full:"Целият период",split:"Раздели периода",missing:"Въведете валидни начало и край за всеки оператор.",range:"Периодът трябва да е в рамките на наема.",overlap:"Периодите на един и същ оператор се застъпват."},
 en:{full:"Full rental period",split:"Split period",missing:"Enter a valid start and end for each operator.",range:"Keep operator dates within the rental period.",overlap:"The same operator has overlapping periods."},
 el:{full:"Περίοδος μίσθωσης",split:"Διαίρεση περιόδου",missing:"Συμπληρώστε έγκυρες ημερομηνίες.",range:"Οι ημερομηνίες πρέπει να είναι εντός μίσθωσης.",overlap:"Οι περίοδοι του ίδιου χειριστή επικαλύπτονται."},
 sr:{full:"Ceo period",split:"Podeli period",missing:"Unesite ispravan početak i kraj.",range:"Period mora biti unutar zakupa.",overlap:"Periodi istog operatera se preklapaju."}
};
type Row={key:number;role:AssignmentRole;id:string;start:string;end:string;shift:string;shift_code:string};
export function DocumentStaffFields({kind,locale,directory,initial,currentUser,periodStart="",periodEnd="",readOnly=false}:{
 kind:RentalKind;locale:Locale;directory:DirectoryPerson[];initial:DocumentAssignment[];currentUser:string;periodStart?:string;periodEnd?:string;readOnly?:boolean
}){
 const w=words[locale],roles=rolesFor(kind);
 const extra=periodWords[locale];
 const rental:Period={start:periodStart,end:periodEnd};
 const defaults=validPeriod(rental)?rental:{start:"",end:""};
 const [rows,setRows]=useState<Row[]>(()=>initial.map((a,i)=>({...a,shift_code:a.shift_code??"",...(a.role==="operator"&&!a.start&&!a.end?defaults:{}),key:i})));
 const [next,setNext]=useState(initial.length);
 const update=(key:number,patch:Partial<Row>)=>setRows(old=>old.map(r=>r.key===key?{...r,...patch}:r));
 const add=()=>{setRows(old=>[...old,{key:next,role:roles[0],id:roles[0]==="prepared"&&directory.some(p=>p.id===currentUser)?currentUser:"",start:"",end:"",shift:"",shift_code:""}]);setNext(n=>n+1);};
 const issue=periodIssue(rows,rental);
 const section=useRef<HTMLElement>(null);
 useEffect(()=>{
  const form=section.current?.closest("form");
  if(!form||!issue||readOnly)return;
  const guard=(event:SubmitEvent)=>{
   event.preventDefault();
   section.current?.querySelector<HTMLElement>("[role=alert]")?.focus();
  };
  form.addEventListener("submit",guard,true);
  return ()=>form.removeEventListener("submit",guard,true);
 },[issue,readOnly]);
 const changeRole=(r:Row,role:AssignmentRole)=>update(r.key,{role,...(role==="operator"&&r.role!=="operator"?defaults:{})});
 const split=(r:Row)=>{
  if(rows.length>=100)return;
  const halves=splitPeriod(r);if(!halves)return;
  setRows(old=>old.flatMap(x=>x.key===r.key?[{...x,...halves[0]},{...x,...halves[1],key:next,id:"",shift:"",shift_code:""}]:[x]));
  setNext(n=>n+1);
 };
 return <section ref={section} className={ui.panel}>
  <h2>{w.title}</h2><p>{w.hint}</p>
  {!readOnly&&<input type="hidden" name="assignments" value={JSON.stringify(rows.map(({role,id,start,end,shift,shift_code})=>({role,id,start,end,shift,shift_code})))}/>}
  {!rows.length&&<p>{w.empty}</p>}
  {rows.map(r=><div className={ui.staffRow} key={r.key}>
   <div className={ui.grid}>
    <label className={ui.field}><span>{w.role}</span><select disabled={readOnly} value={r.role} onChange={e=>changeRole(r,e.target.value as AssignmentRole)}>
     {[...new Set([...roles,r.role])].map(role=><option key={role} value={role}>{roleLabel(role,locale)}</option>)}
    </select></label>
    <label className={ui.field}><span>{w.person}</span><select required disabled={readOnly} value={r.id} onChange={e=>update(r.key,{id:e.target.value})}>
     <option value="">{w.choose}</option>
     {!directory.some(p=>p.id===r.id)&&r.id&&<option value={r.id}>{initial.find(a=>a.id===r.id)?.name||w.unavailable}</option>}
     {directory.map(p=><option key={p.id} value={p.id}>{p.name}{p.title?" · "+p.title:""}</option>)}
    </select></label>
    {r.role==="operator"&&<>
     <label className={ui.field}><span>{w.start}</span><input type="datetime-local" required disabled={readOnly} value={r.start} onChange={e=>update(r.key,{start:e.target.value})}/></label>
     <label className={ui.field}><span>{w.end}</span><input type="datetime-local" required disabled={readOnly} value={r.end} onChange={e=>update(r.key,{end:e.target.value})}/></label>
     <label className={ui.field}><span>{shiftWords(locale).choose}</span>
      <select disabled={readOnly} value={r.shift_code} onChange={e=>update(r.key,{shift_code:e.target.value})}>
       <option value="">{shiftWords(locale).choose}</option>
       {SHIFT_CODES.map(code=><option key={code} value={code}>{shiftWords(locale)[code]}</option>)}
      </select>
     </label>
     <label className={ui.field}><span>{shiftWords(locale).note}</span><input maxLength={80} disabled={readOnly} value={r.shift} onChange={e=>update(r.key,{shift:e.target.value})}/></label>
    </>}
   </div>
   {!readOnly&&<div className={ui.actions}>
    {r.role==="operator"&&<>
     {validPeriod(rental)&&<button type="button" className={ui.secondary} onClick={()=>update(r.key,defaults)}>{extra.full}</button>}
     <button type="button" className={ui.secondary} disabled={!splitPeriod(r)||rows.length>=100} onClick={()=>split(r)}>{extra.split}</button>
    </>}
    <button type="button" className={ui.secondary} onClick={()=>setRows(old=>old.filter(x=>x.key!==r.key))}>{w.remove}</button>
   </div>}
  </div>)}
  {rows.some(r=>r.role==="operator")&&issue&&<p role="alert" tabIndex={-1}>{extra[issue]}</p>}
  {!readOnly&&rows.length<100&&<button type="button" className={ui.secondary} onClick={add}>+ {w.add}</button>}
 </section>;
}
