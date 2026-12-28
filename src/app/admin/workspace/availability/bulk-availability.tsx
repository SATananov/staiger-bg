"use client";
import {useRef,useState} from "react";
import {setBulkAvailable} from "./actions";
import {MachineThumbnail} from "../machines/machine-thumbnail";
import type {CalendarMachine} from "./workspace";
import ui from "./bulk-availability.module.css";

export function BulkAvailability({machines}:{machines:CalendarMachine[]}){
 const [selected,setSelected]=useState<string[]>([]);
 const [query,setQuery]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const eligible=machines.filter(m=>m.status==="unknown"&&m.listing_id);
 const shown=eligible.filter(m=>(m.code+" "+m.title).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 const ids=new Set(selected);
 const listRef=useRef<HTMLDivElement>(null);
 function toggle(id:string){setConfirmed(false);setSelected(old=>old.includes(id)?old.filter(x=>x!==id):old.length<100?[...old,id]:old);}
 function selectVisible(){
  const list=listRef.current;
  if(!list)return;
  const bounds=list.getBoundingClientRect();
  const visible=Array.from(list.querySelectorAll<HTMLElement>("[data-listing-id]")).filter(row=>{
   const rect=row.getBoundingClientRect();
   return rect.top>=bounds.top&&rect.bottom<=bounds.bottom;
  }).map(row=>row.dataset.listingId!).filter(Boolean);
  setConfirmed(false);
  setSelected(old=>[...new Set([...old,...visible])].slice(0,100));
 }
 if(!eligible.length)return null;
 return <details className={ui.panel}>
  <summary>Групово задаване на наличност · {eligible.length} без статус</summary>
  <p>Изберете само машини, чиято наличност сте проверили. До 100 наведнъж. Записите със застъпващи се периоди се проверяват отново при запис.</p>
  <form action={setBulkAvailable} className={ui.form}>
   <label>Търси по код или модел<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
   <div className={ui.actions}><button type="button" onClick={selectVisible} disabled={selected.length>=100||!shown.length}>Избери видимите</button>
    <button type="button" onClick={()=>{setSelected([]);setConfirmed(false);}} disabled={!selected.length}>Изчисти избора</button></div>
   <p role="status">Избрани: {selected.length} от максимум 100. Бутонът избира само изцяло видимите редове в списъка.</p>
   <div ref={listRef} className={ui.list}>{shown.map(m=><label key={m.machine_id} data-listing-id={m.listing_id}><input type="checkbox" checked={ids.has(m.listing_id!)} onChange={()=>toggle(m.listing_id!)} disabled={selected.length>=100&&!ids.has(m.listing_id!)}/>
    <MachineThumbnail preview={m.preview} label={m.title}/><span><strong>{m.code}</strong> · {m.title}</span></label>)}
    {!shown.length&&<p>Няма съвпадения.</p>}</div>
   {selected.map(id=><input key={id} type="hidden" name="listing" value={id}/>)}
   <label className={ui.confirm}><input type="checkbox" name="confirm" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} disabled={!selected.length}/> Потвърждавам, че избраните машини са налични.</label>
   <button className={ui.primary} type="submit" disabled={!selected.length}>Задай налична на избраните ({selected.length})</button>
  </form>
 </details>;
}
