"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {MachineThumbnail,type MachinePreview} from "../machines/machine-thumbnail";
import visualStyles from "../machines/machine-thumbnail.module.css";
import {saveCalendarEvent} from "./actions";
import styles from "./workspace.module.css";
export type CalendarMachine={preview?:MachinePreview;machine_id:string;listing_id:string|null;listing_ids:string[];code:string;title:string;status:string;ends_on:string|null;source:string};
export type CalendarEntry={id:string;listing_id:string;code:string;status:string;starts_on:string;ends_on:string|null;source:string};
const labels:Record<string,string>={available:"Налична",rented:"Под наем",reserved:"Резервирана",repair:"В сервиз",sold:"Продадена",planned:"Планирана оферта",closed:"Приключена",unknown:"Без статус"};
const statuses=["available","rented","reserved","repair","sold","unknown"];
const actions=[["rented","Дай под наем"],["reserved","Резервирай"],["repair","Изпрати в сервиз"],["sold","Отбележи продажба"],["available","Отбележи налична"]];
function dateText(s:string|null){return s?s.split("-").reverse().join("."):"—";}
function shift(s:string,n:number){const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function monday(s:string){return shift(s,-((new Date(s+"T12:00:00Z").getUTCDay()+6)%7));}
function Badge({status}:{status:string}){return <span className={styles.badge} data-status={status}>{labels[status]??status}</span>;}
function EditDialog({machine,today,close}:{machine:CalendarMachine;today:string;close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [status,setStatus]=useState(actions.some(([v])=>v===machine.status)?machine.status:"rented");
 const [override,setOverride]=useState(machine.source==="override"||["rented","reserved","repair","sold"].includes(machine.status));
 useEffect(()=>{const dialog=ref.current;if(dialog&&!dialog.open)dialog.showModal();},[]);
 return <dialog ref={ref} className={styles.dialog} onClose={close}>
  <header><h2>{machine.code}</h2><button type="button" onClick={()=>ref.current?.close()} aria-label="Затвори">×</button></header>
  <p>{machine.title}</p>
  <form action={saveCalendarEvent} className={styles.form}>
   <input type="hidden" name="listing" value={machine.listing_id??""}/>
   <label>Действие<select name="status" value={status} onChange={e=>setStatus(e.target.value)}>{actions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   <div className={styles.dates}><label>От<input type="date" name="start" required defaultValue={today}/></label>
    <label>До<input type="date" name="end" defaultValue={machine.ends_on&&machine.ends_on>=today?machine.ends_on:""} required={!override&&(status==="rented"||status==="reserved")}/></label></div>
   <div>
    <label className={styles.check}><input name="override" type="checkbox" checked={override} onChange={e=>setOverride(e.target.checked)}/> Ръчен статус с приоритет</label>
    <small>Използвайте при забавено връщане или корекция. Без крайна дата остава до премахване.</small>
   </div>
   <button className={styles.primary}>Запази</button>
  </form>
  {machine.source==="override"&&<form action={saveCalendarEvent} className={styles.clear}>
   <input type="hidden" name="listing" value={machine.listing_id??""}/><input type="hidden" name="override" value="on"/>
   <input type="hidden" name="status" value="closed"/><input type="hidden" name="start" value={today}/>
   <button>Премахни ръчния статус</button>
  </form>}
 </dialog>;
}
export function CalendarWorkspace({machines,entries,today}:{machines:CalendarMachine[];entries:CalendarEntry[];today:string}){
 const [view,setView]=useState<"machines"|"calendar">("machines");
 const [search,setSearch]=useState("");
 const [filter,setFilter]=useState("");
 const [week,setWeek]=useState(()=>monday(today));
 const [editingId,setEditingId]=useState<string|null>(null);
 const editing=machines.find(m=>m.machine_id===editingId)??null;

 const shown=machines.filter(m=>(!filter||m.status===filter)&&[m.code,m.title].some(v=>v.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())));
 const days=Array.from({length:7},(_,i)=>shift(week,i));
 return <div className={styles.workspace}>
  <header className={styles.heading}><div><h1>Наличност и календар</h1><p>Управление на машините, наемите и сервизните периоди.</p></div></header>
  <div className={styles.stats}>{statuses.map(s=><button key={s} data-status={s} aria-pressed={filter===s} onClick={()=>setFilter(filter===s?"":s)}>
   <strong>{machines.filter(m=>m.status===s).length}</strong><span>{labels[s]}</span></button>)}</div>
  <div className={styles.toolbar}>
   <div className={styles.tabs}><button aria-pressed={view==="machines"} onClick={()=>setView("machines")}>Машини</button><button aria-pressed={view==="calendar"} onClick={()=>setView("calendar")}>Календар</button></div>
   <label>Търсене<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Код или модел"/></label>
   <label>Статус<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Всички</option>{statuses.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label>
  </div>
  {view==="machines"?<div className={styles.scroll}><table className={styles.table}>
   <thead><tr><th>Машина</th><th>Статус</th><th>До дата</th><th>Управление</th><th>Действие</th></tr></thead>
   <tbody>{shown.map(m=><tr key={m.machine_id}><th><div className={visualStyles.cell}><MachineThumbnail preview={m.preview} label={m.title} link={!!m.preview}/><div><Link href={"/admin/workspace/machines/"+m.machine_id}>{m.code}</Link><small>{m.title}</small></div></div></th>
    <td><Badge status={m.status}/></td><td>{dateText(m.ends_on)}{m.source==="automatic"&&<small>Изтекъл срок</small>}</td>
    <td>{m.source==="override"?"Ръчно":"Автоматично"}</td><td>{m.listing_id?<button onClick={()=>setEditingId(m.machine_id)}>Промени</button>:<Link href={"/admin/workspace/machines/"+m.machine_id}>Отвори досие</Link>}</td>
   </tr>)}</tbody></table>{!shown.length&&<p>Няма машини по тези филтри.</p>}</div>:
   <section className={styles.calendar}><div className={styles.weekNav}><button onClick={()=>setWeek(shift(week,-7))}>← Предишна</button>
    <button onClick={()=>setWeek(monday(today))}>Тази седмица</button><button onClick={()=>setWeek(shift(week,7))}>Следваща →</button></div>
    <div className={styles.scroll}><table className={styles.table}><thead><tr><th>Машина</th>{days.map(d=><th key={d}>{dateText(d).slice(0,5)}</th>)}</tr></thead>
    <tbody>{shown.map(m=><tr key={m.machine_id}><th><div className={visualStyles.cell}><MachineThumbnail preview={m.preview} label={m.title} link={!!m.preview}/><span>{m.code}</span></div></th>{days.map(d=><td key={d}>
     {entries.filter(e=>m.listing_ids.includes(e.listing_id)&&e.starts_on<=d&&(!e.ends_on||e.ends_on>=d)).map(e=><div key={e.source+e.id}><Badge status={e.status}/></div>)}
    </td>)}</tr>)}</tbody></table></div>
   </section>}
  {editing&&<EditDialog machine={editing} today={today} close={()=>setEditingId(null)}/>}
 </div>;
}

/* STAIGER_MACHINE_UNIFIED */
