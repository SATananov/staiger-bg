"use client";
/* eslint @next/next/no-img-element: off */
import {useState} from "react";
import Link from "next/link";
import type {Locale} from "@/config/locales";
import {QUOTE_PATH,QUOTE_UUID} from "@/lib/admin/client-quote";
import ui from "./quote-list.module.css";

export type QuoteListRow={id:string;number:string|number;state:"draft"|"final";customer:string;machine:string;code:string;kind:string;total:string|null;currency:string;valid_until:string;updated_at:string;photo_listing_id?:string;photo_asset_id?:string};
const labels={
 bg:{search:"Търси оферта, клиент или машина",status:"Статус",all:"Всички",draft:"Чернова",final:"Завършена",offer:"Оферта / машина",customer:"Клиент",total:"Общо",valid:"Валидна до",open:"Отвори",preview:"Преглед / PDF",empty:"Няма намерени оферти.",count:"Показани",recent:"Последните 100 оферти",clear:"Изчисти",actions:"Действия"},
 en:{search:"Search quotation, customer or machine",status:"Status",all:"All",draft:"Draft",final:"Final",offer:"Quotation / machine",customer:"Customer",total:"Total",valid:"Valid until",open:"Open",preview:"Preview / PDF",empty:"No matching quotations.",count:"Showing",recent:"Latest 100 quotations",clear:"Clear",actions:"Actions"},
 el:{search:"Αναζήτηση προσφοράς, πελάτη ή μηχανήματος",status:"Κατάσταση",all:"Όλα",draft:"Πρόχειρο",final:"Οριστική",offer:"Προσφορά / μηχάνημα",customer:"Πελάτης",total:"Σύνολο",valid:"Ισχύει έως",open:"Άνοιγμα",preview:"Προεπισκόπηση / PDF",empty:"Δεν βρέθηκαν προσφορές.",count:"Εμφάνιση",recent:"Τελευταίες 100 προσφορές",clear:"Εκκαθάριση",actions:"Ενέργειες"},
 sr:{search:"Pretraži ponudu, klijenta ili mašinu",status:"Status",all:"Sve",draft:"Nacrt",final:"Završena",offer:"Ponuda / mašina",customer:"Klijent",total:"Ukupno",valid:"Važi do",open:"Otvori",preview:"Pregled / PDF",empty:"Nema pronađenih ponuda.",count:"Prikazano",recent:"Poslednjih 100 ponuda",clear:"Očisti",actions:"Radnje"}
};
const languages={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"};
function Thumb({row}:{row:QuoteListRow}){
 const [failed,setFailed]=useState(false);
 const src=row.photo_listing_id&&row.photo_asset_id&&QUOTE_UUID.test(row.photo_listing_id)&&QUOTE_UUID.test(row.photo_asset_id)?"/api/public-catalog-media/"+row.photo_listing_id+"/"+row.photo_asset_id:undefined;
 return <span className={ui.thumb}><img src={src&&!failed?src:"/images/brand/logo-master.svg"} alt="" onError={()=>setFailed(true)}/></span>;
}
export function QuoteList({rows,locale}:{rows:QuoteListRow[];locale:Locale}){
 const [search,setSearch]=useState("");const [status,setStatus]=useState("all");const l=labels[locale];
 const filtered=rows.filter(r=>QUOTE_UUID.test(r.id)&&["draft","final"].includes(r.state)).filter(r=>(status==="all"||r.state===status)&&[r.number,"OFF-"+r.number,r.customer,r.machine,r.code].join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
 const money=(r:QuoteListRow)=>r.total!=null&&r.total!==""&&Number.isFinite(Number(r.total))?new Intl.NumberFormat(languages[locale],{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(r.total))+" "+r.currency:"—";
 const date=(v:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(v||"");return m?m[3]+"."+m[2]+"."+m[1]:"—";};
 return <section className={ui.panel}>
  <div className={ui.filters}>
   <label className={ui.search}><span>{l.search}</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={l.search}/></label>
   <label><span>{l.status}</span><select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">{l.all}</option><option value="draft">{l.draft}</option><option value="final">{l.final}</option></select></label>
   {(search||status!=="all")&&<button className={ui.clear} onClick={()=>{setSearch("");setStatus("all");}}>{l.clear}</button>}
  </div>
  <div className={ui.count} aria-live="polite">{l.count} {filtered.length} / {rows.length} · {l.recent}</div>
  <div className={ui.tableHead}><span>{l.offer}</span><span>{l.customer}</span><span>{l.total}</span><span>{l.valid}</span><span>{l.status}</span><span>{l.actions}</span></div>
  {filtered.length===0&&<p className={ui.empty}>{l.empty}</p>}
  {filtered.map(r=><article className={ui.row} key={r.id}>
   <div className={ui.identity}><Thumb row={r}/><div><Link className={ui.number} href={QUOTE_PATH+"/"+r.id}>OFF-{r.number}</Link><small>{r.machine||"—"} · {r.code||"—"}</small></div></div>
   <div className={ui.cell}><span>{l.customer}</span><strong>{r.customer||"—"}</strong></div>
   <div className={ui.cell}><span>{l.total}</span><strong>{money(r)}</strong></div>
   <div className={ui.cell}><span>{l.valid}</span>{date(r.valid_until)}</div>
   <div className={ui.cell}><span>{l.status}</span><b className={ui.badge+" "+(r.state==="final"?ui.final:ui.draft)}>{l[r.state]}</b></div>
   <div className={ui.actions}><Link className={ui.open} href={QUOTE_PATH+"/"+r.id}>{l.open}</Link>
    <details><summary aria-label={l.actions}>···</summary><div className={ui.menu}><Link href={QUOTE_PATH+"/"+r.id+"/print"} target="_blank">{l.preview}</Link></div></details>
   </div>
  </article>)}
 </section>;
}
