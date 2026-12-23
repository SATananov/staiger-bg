"use client";
import {useState} from "react";
import Link from "next/link";
import {QUOTE_PATH} from "@/lib/admin/client-quote";
import type {Locale} from "@/config/locales";
import styles from "./customer-quote-list.module.css";

const words={
 bg:{number:"Оферта",machine:"Машина",status:"Статус",actions:"Действия",open:"Отвори",prev:"Предишна",next:"Следваща",page:"Страница",draft:"Чернова",final:"Приключена"},
 en:{number:"Quote",machine:"Machine",status:"Status",actions:"Actions",open:"Open",prev:"Previous",next:"Next",page:"Page",draft:"Draft",final:"Final"},
 el:{number:"Προσφορά",machine:"Μηχάνημα",status:"Κατάσταση",actions:"Ενέργειες",open:"Άνοιγμα",prev:"Προηγούμενη",next:"Επόμενη",page:"Σελίδα",draft:"Πρόχειρο",final:"Ολοκληρωμένη"},
 sr:{number:"Ponuda",machine:"Mašina",status:"Status",actions:"Radnje",open:"Otvori",prev:"Prethodna",next:"Sledeća",page:"Stranica",draft:"Nacrt",final:"Završena"}
};
type Row={id:string;number:string;state:string;kind:string;machine:string};

export function CustomerQuoteList({rows,locale,draft,finalLabel,documents}:{rows:Row[];locale:Locale;draft:string;finalLabel:string;documents:string}){
 const [page,setPage]=useState(0);
 const w=words[locale],size=8,pages=Math.ceil(rows.length/size);
 const current=Math.min(page,Math.max(0,pages-1));
 return <>
  <div className={styles.table} role="table" aria-label={w.number}>
   <div className={styles.header} role="row">
    {[w.number,w.machine,w.status,w.actions].map((s,i)=><span role="columnheader" key={i}>{s}</span>)}
   </div>
   {rows.slice(current*size,(current+1)*size).map(q=>
    <div className={styles.row} role="row" key={q.id}>
     <div role="cell"><Link className={styles.number} href={QUOTE_PATH+"/"+q.id}>OFF-{String(q.number).padStart(6,"0")}</Link></div>
     <div role="cell" className={styles.machine}>{q.machine||"—"}</div>
     <div role="cell"><span className={q.state==="draft"?styles.draft:styles.final}>{q.state==="draft"?draft:q.state==="final"?finalLabel:q.state}</span></div>
     <div role="cell" className={styles.actions}>
      <Link href={QUOTE_PATH+"/"+q.id}>{w.open}</Link>
      {q.kind==="rental"&&q.state==="final"&&<Link href={QUOTE_PATH+"/"+q.id+"/documents"}>{documents}</Link>}
     </div>
    </div>
   )}
  </div>
  {pages>1&&<nav className={styles.pagination} aria-label={w.page}>
   <button type="button" disabled={current===0} onClick={()=>setPage(current-1)}>{w.prev}</button>
   <span aria-live="polite">{w.page} {current+1} / {pages}</span>
   <button type="button" disabled={current>=pages-1} onClick={()=>setPage(current+1)}>{w.next}</button>
  </nav>}
 </>;
}
