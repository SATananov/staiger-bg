"use client";
import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import {useState,type FormEvent} from "react";
import Image from "next/image";
import Link from "next/link";
import styles from "./polish.module.css";

async function send(body:object|FormData) {
 const response=await fetch("/api/admin/photo-intake",{method:"POST",...(body instanceof FormData?{body}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
 const data=await response.json();
 if(!response.ok)throw new Error(data.error??"Грешка");
 return data;
}

export function IntakeForm(){
 const [files,setFiles]=useState<File[]>([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [batch,setBatch]=useState(""),[sent,setSent]=useState(0);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault(); if(busy||!files.length)return;
  const element=e.currentTarget,form=new FormData(element);
  setBusy(true);setMessage("Качване…");
  let id=batch;
  try{
   if(!id){const r=await send({action:"create",reference:form.get("reference"),note:form.get("note"),source:form.get("source")});id=r.id;setBatch(id);}
   for(let i=sent;i<files.length;i++){
    const upload=new FormData();upload.set("batch",id);upload.set("slot",String(i+1));upload.set("file",files[i]);
    await send(upload);setSent(i+1);
   }
   await send({action:"submit",batch:id});
   setMessage("Изпратено за преглед в офиса.");
   setBatch("");setSent(0);setFiles([]);element.reset();
  }catch{setMessage("Качването не завърши. Опитайте отново. Номер на групата "+(id||"—"));}
  finally{setBusy(false);}
 }
 return <section className={styles.card}>
 <div className={styles.heading}><div><span className={styles.eyebrow}>ПОДАВАНЕ</span><h2>Изпрати снимки</h2></div></div>
 <form onSubmit={submit} className={styles.form}>
 <label className={styles.field}>Номер или описание на машината<input name="reference" placeholder="Например M09-404-S или модел" required maxLength={160} disabled={!!batch}/></label>
 <label className={styles.field}>Източник<select name="source" defaultValue="unknown" disabled={!!batch}><option value="unknown">Не е посочен</option><option value="base">Наша база</option><option value="dealer">Дилър или доставчик</option><option value="site">Обект или клиент</option><option value="other">Друг</option></select></label>
 <label className={styles.field}>Бележка <small>по желание</small><textarea name="note" rows={2} placeholder="Допълнителна информация за офиса" maxLength={1000} disabled={!!batch}/></label>
 <div className={styles.upload}>
 <strong>Снимки на машината</strong><span>До 10 снимки · JPG, PNG или WebP · до 5 MB всяка</span>
 <label className={styles.fileButton}>Избери снимки<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={!!batch||busy} onChange={e=>{
  const list=Array.from(e.target.files??[]);
  if(list.length>10||list.some(f=>f.size>5242880)){setFiles([]);setMessage("Изберете до 10 снимки по 5 MB.");e.target.value="";return;}
  setFiles(list);setMessage("");
 }}/></label>
 </div>
 {files.length>0&&<ul className={styles.fileList}>{files.map((f,i)=><li key={i}><span>{f.name}</span><button type="button" className={styles.secondary} disabled={!!batch||busy} onClick={()=>setFiles(files.filter((_,j)=>i!==j))}>Премахни</button></li>)}</ul>}
 <div className={styles.actions}><button className={styles.primary} disabled={busy||!files.length}>{busy?"Качване…":"Изпрати за преглед"}</button></div>
 {message&&<p className={styles.message} role="status">{message}</p>}
 </form></section>;
}

type Row={id:string;reference:string;note:string;status:string;review_note:string;actor:string;created:string;count?:number;source?:string};
const statusName=(s:string)=>({submitted:"За преглед",approved:"Одобрени",returned:"Върнати"} as Record<string,string>)[s]??s;
export function OfficeQueue({rows,grants,people,authors=[],setup}:{authors?:{user_id:string;display_name?:string;email?:string}[];setup?:boolean;rows?:unknown[];grants?:{id:string;enabled:boolean}[];people?:{user_id:string;display_name?:string;email?:string}[]}){
 const [filter,setFilter]=useState("submitted"),[query,setQuery]=useState(""),[staffQuery,setStaffQuery]=useState("");
 const [message,setMessage]=useState(""),[detail,setDetail]=useState<{files:{slot:number;name:string}[]}|null>(null),[selected,setSelected]=useState(""),[busy,setBusy]=useState(false);
 const [author,setAuthor]=useState("all"),[date,setDate]=useState(""),[viewMode,setViewMode]=useState<"table"|"cards">("table");
 const authorName=(id:string)=>{const a=authors.find(p=>p.user_id===id);return a?.display_name||a?.email||id||"Неизвестен";};
 const allRows=(rows??[]) as Row[];
 const matching=allRows.filter(r=>(filter==="all"||r.status===filter)&&r.reference.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())&&(author==="all"||r.actor===author)&&(!date||(r.created&&new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Sofia",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(r.created))===date)));
 const dateLabel=(v:string)=>v?new Intl.DateTimeFormat("bg-BG",{timeZone:"Europe/Sofia",dateStyle:"short",timeStyle:"short"}).format(new Date(v)):"—";
 async function view(id:string){
  try{
   const r=await fetch("/api/admin/photo-intake/details?batch="+id);
   if(!r.ok)throw new Error();setDetail(await r.json());setSelected(id);
  }catch{setMessage("Детайлите не са достъпни.");}
 }
 async function action(body:object){
  if(busy)return;
  setBusy(true);
  try{await send(body);setMessage("Промяната е запазена.");window.location.reload();}
  catch{setMessage("Промяната не е извършена.");setBusy(false);}
 }
 if(setup)return <section className={styles.card}><button className={styles.primary} disabled={busy} onClick={()=>action({action:"setup"})}>Създай частно хранилище</button>{message&&<p role="status">{message}</p>}</section>;
 return <div className={styles.stack}>
 {rows&&<section className={styles.card}>
 <div className={styles.heading}><div><span className={styles.eyebrow}>ОФИС</span><h2>Преглед на предложения</h2></div><span className={styles.count}>{rows.length}</span></div>
 <div className={styles.filters}>
 <label>Търси<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Номер или описание"/></label>
 <label>Служител<select value={author} onChange={e=>setAuthor(e.target.value)}><option value="all">Всички</option>{[...new Set(allRows.map(r=>r.actor))].map(id=><option key={id} value={id}>{authorName(id)}</option>)}</select></label>
 <label>Дата<BulgarianDateInput value={date} onChange={e=>setDate(e.target.value)}/></label>
 <label>Състояние<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Всички</option><option value="submitted">За преглед</option><option value="approved">Одобрени</option><option value="returned">Върнати</option></select></label>
 </div>
 <div className={styles.resultsBar}>
 <p><strong>{matching.length}</strong> предложения</p>
 <div className={styles.viewToggle} role="group" aria-label="Изглед на предложенията">
 <button type="button" aria-pressed={viewMode==="table"} onClick={()=>setViewMode("table")}>Таблица</button>
 <button type="button" aria-pressed={viewMode==="cards"} onClick={()=>setViewMode("cards")}>Карти</button></div></div>
 {viewMode==="cards"&&!matching.length&&<p className={styles.empty}>{allRows.length?"Няма резултати за тези филтри.":"Няма изпратени снимки за преглед."}</p>}
 {viewMode==="table"?<div className={styles.tableWrap}><table className={styles.table}>
 <thead><tr><th>Снимка</th><th>Машина</th><th>Служител</th><th>Дата</th><th>Снимки</th><th>Състояние</th><th>Действие</th></tr></thead>
 <tbody>{!matching.length&&<tr><td colSpan={7} className={styles.empty}>{allRows.length?"Няма резултати за тези филтри.":"Няма изпратени снимки за преглед."}</td></tr>}{matching.map(r=><tr key={r.id}><td>{!!r.count&&<Image className={styles.thumbnail} unoptimized src={"/api/admin/photo-intake?batch="+r.id+"&slot=1&preview=1"} alt={"Снимка: "+r.reference} width={72} height={52}/>}</td><td>{r.reference}</td><td>{authorName(r.actor)}</td><td>{dateLabel(r.created)}</td><td>{r.count??"—"}</td><td>{statusName(r.status)}</td><td><div className={styles.actions}><Link className={styles.secondary} href={"/admin/workspace/photo-intake/review/"+r.id}>Преглед</Link>
 {r.status==="submitted"&&<button type="button" className={styles.danger} disabled={busy} onClick={()=>{const note=window.prompt("Причина за връщане");if(note?.trim())void action({action:"return",batch:r.id,note});}}>Върни</button>}</div></td></tr>)}</tbody>
 </table></div>:viewMode==="cards"&&<div className={styles.list}>{matching.map(r=><article key={r.id} className={styles.row}>
 {!!r.count&&<Image className={styles.cardThumbnail} unoptimized src={"/api/admin/photo-intake?batch="+r.id+"&slot=1&preview=1"} alt={"Снимка: "+r.reference} width={240} height={140}/>}
 <div className={styles.rowHead}><strong>{r.reference}</strong><span className={styles.badge}>{statusName(r.status)}</span></div>
 <p>{authorName(r.actor)} · {dateLabel(r.created)} · {r.count??"—"} снимки</p>{r.note&&<p>{r.note}</p>}
 <div className={styles.actions}><button type="button" className={styles.secondary} onClick={()=>view(r.id)}>Снимки</button><Link className={styles.primary} href={"/admin/workspace/photo-intake/review/"+r.id}>Преглед</Link>
 {r.status==="submitted"&&<button type="button" className={styles.danger} disabled={busy} onClick={()=>{const note=window.prompt("Причина за връщане");if(note?.trim())void action({action:"return",batch:r.id,note});}}>Върни</button>}</div>
 </article>)}</div>}

 {detail&&<div className={styles.detail}><div className={styles.rowHead}><h3>Оригинали</h3><button className={styles.secondary} onClick={()=>setDetail(null)}>Затвори</button></div>
 <div className={styles.previews}>{detail.files.map(f=><div key={f.slot}><Image unoptimized alt={f.name} width={160} height={110} src={"/api/admin/photo-intake?batch="+selected+"&slot="+f.slot+"&preview=1"}/><a href={"/api/admin/photo-intake?batch="+selected+"&slot="+f.slot}>{f.name}</a></div>)}</div></div>}
 </section>}
 {grants&&people&&<details className={styles.card}><summary className={styles.summary}><span><span className={styles.eyebrow}>УПРАВЛЕНИЕ</span><strong>Достъп за подаване</strong></span><span className={styles.count}>{grants.filter(g=>g.enabled).length} разрешени</span></summary>
 <label className={styles.search}>Търси служител<input value={staffQuery} onChange={e=>setStaffQuery(e.target.value)} placeholder="Име или имейл"/></label>
 <div className={styles.list}>{grants.filter(g=>{const p=people.find(p=>p.user_id===g.id);return [p?.display_name,p?.email].join(" ").toLocaleLowerCase().includes(staffQuery.trim().toLocaleLowerCase());}).map(g=>{
  const person=people.find(p=>p.user_id===g.id);
  return <div className={styles.accessRow} key={g.id}><div className={styles.rowHead}><div><strong>{person?.display_name||person?.email||g.id}</strong>{person?.display_name&&person.email&&<small className={styles.sub}>{person.email}</small>}</div>
  <span className={g.enabled?styles.enabled:styles.badge}>{g.enabled?"Разрешен":"Без достъп"}</span></div>
  <button className={g.enabled?styles.danger:styles.secondary} disabled={busy} onClick={()=>action({action:"grant",target:g.id,enabled:!g.enabled})}>{g.enabled?"Отнеми":"Разреши"}</button></div>;
 })}</div></details>}
 {message&&<p className={styles.message} role="status">{message}</p>}
 </div>;
}
