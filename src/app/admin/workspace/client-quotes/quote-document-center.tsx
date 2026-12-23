import Image from "next/image";
import Link from "next/link";
import type {Locale} from "@/config/locales";
import {QUOTE_PATH,QUOTE_UUID} from "@/lib/admin/client-quote";
import {rentalDocsPath,type RentalKind} from "@/lib/admin/rental-documents";
import {rentalWords} from "@/lib/admin/rental-document-labels";
import ui from "./quote-document-center.module.css";

export const views=["all","quotes","contracts","protocols","drafts"] as const;
export type CenterView=typeof views[number];
type Doc={id:string;number:string;kind:RentalKind;state:"draft"|"final"};
export type CenterRow={id:string;number:string;state:"draft"|"final";customer:string;machine:string;code:string;total:string|null;currency:string;valid_until:string;photo_listing_id?:string;photo_asset_id?:string;docs:Doc[]};
const labels={
 bg:{tabs:["Всички","Оферти","Договори","Протоколи","Чернови"],search:"Търси клиент, машина или номер",find:"Търси",clear:"Изчисти",docs:"Документи",quote:"Оферта",open:"Отвори",pdf:"PDF",manage:"Управление на документите",empty:"Няма намерени записи.",none:"Няма създадени документи.",prepare:"Подготви документи",valid:"Валидна до",total:"Общо",previous:"Предишни",next:"Следващи",shown:"Показани",final:"Завършен",draft:"Чернова"},
 en:{tabs:["All","Quotations","Agreements","Protocols","Drafts"],search:"Search customer, machine or number",find:"Search",clear:"Clear",docs:"Documents",quote:"Quotation",open:"Open",pdf:"PDF",manage:"Manage documents",empty:"No matching records.",none:"No documents created.",prepare:"Prepare documents",valid:"Valid until",total:"Total",previous:"Previous",next:"Next",shown:"Shown",final:"Final",draft:"Draft"},
 el:{tabs:["Όλα","Προσφορές","Συμβάσεις","Πρωτόκολλα","Πρόχειρα"],search:"Αναζήτηση πελάτη, μηχανήματος ή αριθμού",find:"Αναζήτηση",clear:"Καθαρισμός",docs:"Έγγραφα",quote:"Προσφορά",open:"Άνοιγμα",pdf:"PDF",manage:"Διαχείριση εγγράφων",empty:"Δεν βρέθηκαν εγγραφές.",none:"Δεν υπάρχουν έγγραφα.",prepare:"Προετοιμασία εγγράφων",valid:"Ισχύει έως",total:"Σύνολο",previous:"Προηγούμενα",next:"Επόμενα",shown:"Εμφάνιση",final:"Οριστικό",draft:"Πρόχειρο"},
 sr:{tabs:["Sve","Ponude","Ugovori","Zapisnici","Nacrti"],search:"Pretraži klijenta, mašinu ili broj",find:"Traži",clear:"Očisti",docs:"Dokumenti",quote:"Ponuda",open:"Otvori",pdf:"PDF",manage:"Upravljanje dokumentima",empty:"Nema rezultata.",none:"Nema dokumenata.",prepare:"Pripremi dokumente",valid:"Važi do",total:"Ukupno",previous:"Prethodno",next:"Sledeće",shown:"Prikazano",final:"Završeno",draft:"Nacrt"}
};
function href(view:CenterView,q:string,offset=0){
 const p=new URLSearchParams({view});if(q)p.set("q",q);if(offset)p.set("offset",String(offset));
 return QUOTE_PATH+"?"+p.toString();
}
function Thumb({row}:{row:CenterRow}){
 const src=row.photo_listing_id&&row.photo_asset_id&&QUOTE_UUID.test(row.photo_listing_id)&&QUOTE_UUID.test(row.photo_asset_id)
  ?"/api/public-catalog-media/"+row.photo_listing_id+"/"+row.photo_asset_id:"/images/brand/logo-master.svg";
 return <span className={ui.thumb}><Image src={src} alt="" width={64} height={46} unoptimized /></span>;
}
function date(v:string){const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(v||"");return m?m[3]+"."+m[2]+"."+m[1]:"—";}
export function QuoteDocumentCenter({rows,more,view,search,offset,locale}:{rows:CenterRow[];more:boolean;view:CenterView;search:string;offset:number;locale:Locale}){
 const l=labels[locale],w=rentalWords(locale);
 const noPrice=({bg:"Цена не е въведена",en:"Price not entered",el:"Δεν έχει οριστεί τιμή",sr:"Cena nije uneta"})[locale]; const money=(r:CenterRow)=>r.total!=null&&r.total!==""&&Number.isFinite(Number(r.total))?new Intl.NumberFormat(locale,{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(r.total))+" "+r.currency:noPrice;
 const visible=(d:Doc)=>view==="contracts"?d.kind==="contract":view==="protocols"?!["contract","extension","settlement"].includes(d.kind):view==="drafts"?d.state==="draft":true;
 return <>
  <nav className={ui.tabs} aria-label={l.docs}>{views.map((v,i)=><Link key={v} href={href(v,search)} aria-current={v===view?"page":undefined}>{l.tabs[i]}</Link>)}</nav>
  <section className={ui.panel}>
   <form className={ui.search} action={QUOTE_PATH} method="get">
    <input type="hidden" name="view" value={view}/>
    <label><span>{l.search}</span><input type="search" name="q" defaultValue={search} maxLength={200} placeholder={l.search}/></label>
    <button className={ui.primary}>{l.find}</button>
    {search&&<Link className={ui.secondary} href={href(view,"")}>{l.clear}</Link>}
   </form>
   <p className={ui.count} aria-live="polite">{l.shown} {rows.length}</p>
   {!rows.length&&<p className={ui.empty}>{l.empty}</p>}
   {rows.filter(r=>QUOTE_UUID.test(r.id)).map(r=>{
    const docs=(Array.isArray(r.docs)?r.docs:[]).filter(d=>QUOTE_UUID.test(d.id)&&visible(d));
    const path=rentalDocsPath(r.id);
    return <article className={ui.card} key={r.id}>
     <div className={ui.cardHead}>
      <div className={ui.identWrap}><Thumb row={r}/><div className={ui.identity}><span className={ui.eyebrow}>{r.customer||"—"}</span>
       <Link className={ui.number} href={QUOTE_PATH+"/"+r.id}>OFF-{r.number}</Link>
       <span>{r.machine||"—"} · {r.code||"—"}</span></div></div>
      <div className={ui.meta}><span>{l.total}</span><strong>{money(r)}</strong></div>
      <div className={ui.meta}><span>{l.valid}</span><strong>{date(r.valid_until)}</strong></div>
      <span className={ui.badge+" "+(r.state==="final"?ui.final:ui.draft)}>{r.state==="final"?l.final:l.draft}</span>
      <div className={ui.actions}><Link className={ui.secondary} href={QUOTE_PATH+"/"+r.id}>{l.quote} · {l.open}</Link>
       <Link className={ui.secondary} href={QUOTE_PATH+"/"+r.id+"/print"} target="_blank">{l.pdf}</Link></div>
     </div>
     {(docs.length>0||r.state==="final")&&<details className={ui.details} open={view==="contracts"||view==="protocols"||undefined}>
      <summary>{l.docs} <span className={ui.countBadge}>{docs.length}</span></summary>
      <div className={ui.docList}>
       {docs.map(d=><div className={ui.doc} key={d.id}>
        <div><strong>{w.types[d.kind]??d.kind}</strong><small>№ {d.number}</small></div>
        <span className={ui.badge+" "+(d.state==="final"?ui.final:ui.draft)}>{d.state==="final"?l.final:l.draft}</span>
        <div className={ui.actions}><Link className={ui.secondary} href={path+"/"+d.id}>{l.open}</Link>
         <Link className={ui.secondary} href={path+"/"+d.id+"/print"} target="_blank">{l.pdf}</Link></div>
       </div>)}
       {!docs.length&&<p>{l.none}</p>}
       {r.state==="final"&&<Link className={ui.manage} href={path}>{docs.length?l.manage:l.prepare} →</Link>}
      </div>
     </details>}
    </article>;
   })}
   {(offset>0||more)&&<nav className={ui.pagination}>
    {offset>0&&<Link className={ui.secondary} href={href(view,search,Math.max(0,offset-50))}>← {l.previous}</Link>}
    {more&&<Link className={ui.secondary} href={href(view,search,offset+50)}>{l.next} →</Link>}
   </nav>}
  </section>
 </>;
}
