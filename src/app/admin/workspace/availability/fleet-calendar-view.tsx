"use client";
import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import {useMemo,useRef,useState,useSyncExternalStore} from "react";
import Link from "next/link";
import {MachineThumbnail} from "../machines/machine-thumbnail";
import type {CalendarMachine,CalendarEntry} from "./workspace";
import {fleetDay,fleetLabels,fleetStatuses,indexFleetEntries,monthCells,monthStart,shiftMonth,utcDate,
 type FleetStatus} from "./fleet-calendar";
import ui from "./fleet-calendar.module.css";

type FleetView="cards"|"rows"|"table";
const viewKey="staiger.fleet-calendar.view";
const viewEvent="staiger-fleet-view";
function readView():FleetView {
 try {const value=window.localStorage.getItem(viewKey);return value==="rows"||value==="table"?value:"cards";} catch {return "cards";}
}
function subscribeView(listener:()=>void){
 window.addEventListener("storage",listener);window.addEventListener(viewEvent,listener);
 return ()=>{window.removeEventListener("storage",listener);window.removeEventListener(viewEvent,listener);};
}
let temporaryView:FleetView|undefined;
function viewSnapshot():FleetView{return temporaryView??readView();}
function saveView(view:FleetView){
 try {window.localStorage.setItem(viewKey,view);temporaryView=undefined;} catch {temporaryView=view;}
 window.dispatchEvent(new Event(viewEvent));
}
const compactLabels:Record<FleetStatus,string>={available:"Налични",rented:"Наем",reserved:"Резерв.",repair:"Сервиз",sold:"Продад.",unknown:"Без статус",review:"Проверка"};
const weekdays=["Пон","Вт","Ср","Чт","Пт","Сб","Нд"];
const formatMonth=(key:string)=>new Intl.DateTimeFormat("bg-BG",{month:"long",year:"numeric",timeZone:"UTC"}).format(utcDate(key));
const formatDay=(key:string)=>new Intl.DateTimeFormat("bg-BG",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(utcDate(key));
const shortDate=(key:string)=>key.split("-").reverse().join(".");

export function FleetCalendarView({machines,entries,today,search,weeklyMachines,initialDate=""}:{machines:CalendarMachine[];entries:CalendarEntry[];today:string;search:string;weeklyMachines:CalendarMachine[];initialDate?:string}){
 const [month,setMonth]=useState(()=>monthStart(initialDate||today));
 const [selected,setSelected]=useState(initialDate||today);
 const [status,setStatus]=useState<FleetStatus|"all">("all");
 const [limit,setLimit]=useState(30);
 const view=useSyncExternalStore(subscribeView,viewSnapshot,()=>"cards" as FleetView);
 const calendarRef=useRef<HTMLDivElement>(null);
 const detailsRef=useRef<HTMLElement>(null);
 const index=useMemo(()=>indexFleetEntries(machines,entries),[machines,entries]);
 const matched=useMemo(()=>machines.filter(m=>(m.code+" "+m.title).toLocaleLowerCase("bg").includes(search.trim().toLocaleLowerCase("bg"))),[machines,search]);
 const cells=useMemo(()=>monthCells(month),[month]);
 const results=useMemo(()=>{
  const days=new Map<string,Map<FleetStatus,number>>();
  for(const day of cells){
   if(!day)continue;
   const counts=new Map<FleetStatus,number>(fleetStatuses.map(s=>[s,0]));
   for(const m of matched){
    const value=fleetDay(m,index.get(m.machine_id)??[],day,today).status;
    counts.set(value,(counts.get(value)??0)+1);
   }
   days.set(day,counts);
  }
  return days;
 },[cells,matched,index,today]);
 const selectedRows=useMemo(()=>matched.map(m=>({machine:m,day:fleetDay(m,index.get(m.machine_id)??[],selected,today)})),[matched,index,selected,today]);
 const visible=selectedRows.filter(r=>status==="all"||r.day.status===status);
 const counts=results.get(selected);
 function selectDay(day:string,s:FleetStatus|"all"="all"){setSelected(day);setStatus(s);setLimit(30);}
 function jumpToDetails(){
  detailsRef.current?.scrollIntoView({block:"start",behavior:"auto"});
  detailsRef.current?.focus({preventScroll:true});
 }
 function jumpToDate(day:string){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<"1900-01-01"||day>"9990-12-31")return;
  const parsed=utcDate(day);
  if(Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==day)return;
  setMonth(monthStart(day));selectDay(day);
 }
 function showStatus(day:string,s:FleetStatus){
  selectDay(day,s);
  requestAnimationFrame(jumpToDetails);
 }
 function moveMonth(n:number){const next=shiftMonth(month,n);setMonth(next);selectDay(next);}
 return <section className={ui.root} aria-label="Визуален календар на машинния парк">
  <header className={ui.header}>
   <div><h2>Визуален календар</h2><p>Общ преглед на регистрираните машини по дата.</p></div>
   <div className={ui.navigation}>
    <button data-fleet-control="" type="button" onClick={()=>moveMonth(-1)} aria-label="Предишен месец">←</button>
    <strong aria-live="polite">{formatMonth(month)}</strong>
    <button data-fleet-control="" type="button" onClick={()=>moveMonth(1)} aria-label="Следващ месец">→</button>
    <button data-fleet-control="" type="button" onClick={()=>{setMonth(monthStart(today));selectDay(today);}}>Днес</button>
    <label className={ui.dateJump}>Към дата
     <BulgarianDateInput value={selected} min="1900-01-01" max="9990-12-31" onChange={e=>jumpToDate(e.target.value)}/>
    </label>
   </div>
  </header>
  <div className={ui.legend} aria-label="Легенда на статусите">
   {fleetStatuses.map(s=><span key={s} data-status={s}><i aria-hidden="true"/>{fleetLabels[s]}</span>)}
  </div>
  <div className={ui.selection}>
   <span>Избрана дата <strong>{formatDay(selected)}</strong></span>
   <button data-fleet-control="" type="button" onClick={jumpToDetails}>Виж машините ↓</button>
  </div>
  <div className={ui.content}>
   <div ref={calendarRef} className={ui.calendarScroll}>
    <div className={ui.grid}>
     {weekdays.map(d=><div className={ui.weekday} key={d}>{d}</div>)}
     {cells.map((day,i)=>day?<div key={day} className={ui.day} data-selected={day===selected} data-today={day===today} data-weekend={i%7>4}>
      <button data-fleet-control="" type="button" className={ui.dateButton} aria-pressed={day===selected} aria-label={formatDay(day)} onClick={()=>selectDay(day)}>
       {Number(day.slice(-2))}{day===today&&<small>Днес</small>}
      </button>
      <div className={ui.counts}>{fleetStatuses.filter(s=>(results.get(day)?.get(s)??0)>0).map(s=><button data-fleet-control="" type="button" key={s} className={ui.count} data-status={s}
       title={fleetLabels[s]+" · "+results.get(day)!.get(s)}
       aria-label={formatDay(day)+", "+fleetLabels[s]+" "+results.get(day)!.get(s)} onClick={()=>showStatus(day,s)}>
       <b>{results.get(day)!.get(s)}</b><span>{compactLabels[s]}</span>
      </button>)}</div>
     </div>:<div key={"empty"+i} className={ui.blank} aria-hidden="true"/>)}
    </div>
   </div>
   <aside ref={detailsRef} tabIndex={-1} className={ui.details} aria-label="Машини за избраната дата">
    <div className={ui.detailHeader}><h3>Машини · {formatDay(selected)}</h3>
     <button data-fleet-control="" type="button" onClick={()=>calendarRef.current?.scrollIntoView({block:"start",behavior:"auto"})}>↑ Към календара</button>
    </div>
    <p>{selectedRows.length} машини · {selected>today?"По планираните периоди":selected<today?"По наличните записи":"Към днешна дата"}</p>
    <div className={ui.filters}>
     <button data-fleet-control="" type="button" aria-pressed={status==="all"} onClick={()=>{setStatus("all");setLimit(30);}}>Всички · {selectedRows.length}</button>
     {fleetStatuses.filter(s=>(counts?.get(s)??0)>0).map(s=><button data-fleet-control="" type="button" key={s} data-status={s} aria-pressed={status===s}
      onClick={()=>{setStatus(s);setLimit(30);}}>{fleetLabels[s]} · {counts?.get(s)??0}</button>)}
    </div>
    <div className={ui.viewToolbar}>
     <span>Изглед на машините</span>
     <div className={ui.viewSwitch} role="group" aria-label="Изглед на машините">
      {([["cards","Карти"],["rows","Редове"],["table","Таблица"]] as const).map(([key,label])=><button data-fleet-control="" key={key} type="button" aria-pressed={view===key} onClick={()=>saveView(key)}>{label}</button>)}
     </div>
    </div>
    {view==="table"?<div className={ui.tableScroll}>
     <table className={ui.table}>
      <thead><tr><th>Машина</th><th>Статус</th><th>Период</th><th>Действия</th></tr></thead>
      <tbody>{visible.slice(0,limit).map(({machine:m,day})=><tr key={m.machine_id}>
       <td><div className={ui.machineHead}><MachineThumbnail preview={m.preview} label={m.title}/><div><Link href={"/admin/workspace/machines/"+m.machine_id}>{m.code}</Link><span>{m.title}</span></div></div></td>
       <td><span className={ui.pill} data-status={day.status}>{fleetLabels[day.status]}</span></td>
       <td>{day.entries.filter(e=>e.status!=="available").map(e=><small key={e.source+e.id}>{fleetLabels[e.status as FleetStatus]??e.status} · {shortDate(e.starts_on)} – {e.ends_on?shortDate(e.ends_on):"без край"}</small>)}</td>
       <td><div className={ui.links}><Link href={"/admin/workspace/machines/"+m.machine_id}>Досие</Link>
        {weeklyMachines.find(w=>w.machine_id===m.machine_id)?.listing_id&&<Link href={"/admin/workspace/availability?listing="+weeklyMachines.find(w=>w.machine_id===m.machine_id)!.listing_id+"&date="+selected}>Седмичен преглед</Link>}</div></td>
      </tr>)}</tbody>
     </table>
     {!visible.length&&<p>Няма машини по тези филтри.</p>}
    </div>:<div className={view==="rows"?ui.listRows:ui.rows}>
     {!visible.length&&<p>Няма машини по тези филтри.</p>}
     {visible.slice(0,limit).map(({machine:m,day})=><article key={m.machine_id} className={ui.machine}>
      <div className={ui.machineHead}><MachineThumbnail preview={m.preview} label={m.title}/>
       <div><Link href={"/admin/workspace/machines/"+m.machine_id}>{m.code}</Link><span>{m.title}</span></div></div>
      <span className={ui.pill} data-status={day.status}>{fleetLabels[day.status]}</span>
      <div className={ui.periods}>{day.entries.filter(e=>e.status!=="available").map(e=><small key={e.source+e.id}>
       {fleetLabels[e.status as FleetStatus]??e.status} · {shortDate(e.starts_on)} – {e.ends_on?shortDate(e.ends_on):"без край"}
      </small>)}</div>
      <div className={ui.links}>
       <Link href={"/admin/workspace/machines/"+m.machine_id}>Досие</Link>
       {weeklyMachines.find(w=>w.machine_id===m.machine_id)?.listing_id&&<Link href={"/admin/workspace/availability?listing="+weeklyMachines.find(w=>w.machine_id===m.machine_id)!.listing_id+"&date="+selected}>Седмичен преглед</Link>}
      </div>
     </article>)}
     {visible.length>limit&&<button data-fleet-control="" type="button" onClick={()=>setLimit(n=>n+30)}>Покажи още · {visible.length-limit}</button>}
    </div>}
    {view==="table"&&visible.length>limit&&<button data-fleet-control="" type="button" onClick={()=>setLimit(n=>n+30)}>Покажи още · {visible.length-limit}</button>}
   </aside>
  </div>
  <p className={ui.note}>Всяка машина се брои веднъж за ден. „За проверка“ означава застъпване или непотвърдено връщане. При липса на данни се показва „Без статус“. Бъдещите стойности са ориентировъчни.</p>
 </section>;
}
