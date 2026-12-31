"use client";
import {useState,type ReactNode} from "react";
import Link from "next/link";
import styles from "./site-pages-dashboard.module.css";

type Row={name:string;editHref:string;publicHref:string;status:string;editable:boolean};

export function SitePageViews({rows,tools,children}:{
 rows:Row[];tools:ReactNode;children:ReactNode;
}){
 const [view,setView]=useState<"cards"|"table">("cards");
 return <section className={styles.views}>
  <div className={styles.toolbar}>
   {tools}
   <div className={styles.viewSwitch} role="group" aria-label="Изглед">
    <button type="button" aria-pressed={view==="cards"} onClick={()=>setView("cards")}>▦ Карти</button>
    <button type="button" aria-pressed={view==="table"} onClick={()=>setView("table")}>☷ Таблица</button>
   </div>
  </div>
  {view==="cards"?children:
   <div className={styles.tableWrap}><table className={styles.pageTable}>
    <thead><tr><th>Страница</th><th>Състояние</th><th>Действия</th></tr></thead>
    <tbody>{rows.map(row=><tr key={row.editHref}>
     <td><strong>{row.name}</strong></td><td>{row.status}</td>
     <td><div className={styles.actions}>
      <Link className={styles.primary} href={row.editHref}>{row.editable?"Редактирай":"Преглед"}</Link>
      <Link className={styles.secondary} href={row.publicHref} target="_blank" rel="noreferrer">Виж сайта ↗</Link>
     </div></td>
    </tr>)}</tbody>
   </table></div>}
 </section>;
}