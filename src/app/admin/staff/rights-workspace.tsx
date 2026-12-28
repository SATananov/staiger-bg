"use client";
import {useState,type ReactNode} from "react";
import styles from "./rights-workspace.module.css";
type Module={id:string;label:string;content:ReactNode};
export function RightsWorkspace({general,modules,initial}:{general:ReactNode;modules:Module[];initial:string}) {
 const all=[{id:"general",label:"Общи права",content:general},...modules];
 const [active,setActive]=useState(()=>all.some(m=>m.id===initial)?initial:"general");
 const [query,setQuery]=useState("");
 const [dirty,setDirty]=useState<Record<string,boolean>>({});
 const visible=all.filter(m=>m.label.toLocaleLowerCase("bg").includes(query.trim().toLocaleLowerCase("bg")));
 if(!modules.length)return <>{general}</>;
 return <div className={styles.workspace}>
  <aside className={styles.sidebar}>
   <h2>Раздели на правата</h2>
   <label className={styles.search}>Търсене<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Намери раздел…"/></label>
   <nav className={styles.nav} aria-label="Раздели на правата">
    {visible.map(m=><button key={m.id} type="button" aria-current={active===m.id?"true":undefined} onClick={()=>setActive(m.id)}>{m.label}{dirty[m.id]&&<span className={styles.dot} title="Незапазени промени" aria-label="Незапазени промени"/>}</button>)}
    {!visible.length&&<p>Няма намерени раздели.</p>}
   </nav>
   <label className={styles.mobile}>Раздел<select value={active} onChange={e=>setActive(e.target.value)}>{all.map(m=><option key={m.id} value={m.id}>{m.label}{dirty[m.id]?" •":""}</option>)}</select></label>
  </aside>
  <div className={styles.content}>
   <div className={styles.heading}><span>Роли и права</span><h2>{all.find(m=>m.id===active)?.label}</h2></div>
   {all.map(m=><div key={m.id} hidden={active!==m.id} className={styles.panel}
     onChangeCapture={e=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)setDirty(d=>({...d,[m.id]:true}));}}
   >{m.content}</div>)}
   {dirty[active]&&<p className={styles.notice} role="status">Имате незапазени промени в този раздел.</p>}
  </div>
 </div>;
}
