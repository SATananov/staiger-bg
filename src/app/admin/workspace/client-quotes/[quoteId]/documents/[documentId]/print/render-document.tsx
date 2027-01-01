import {DocumentLanguageBar} from "@/app/admin/ui/document-language-bar";
import {DocumentTextPreview,PreviewText} from "@/app/admin/ui/document-preview";
import type {QuotePreviewLanguage} from "@/lib/admin/quote-preview-language";
import {requireQuoteAccess} from "@/app/admin/staff/quote-access-check";
import toolbar from "@/app/admin/workspace/client-quotes/print-toolbar.module.css";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {QUOTE_UUID} from "@/lib/admin/client-quote";
import {parseRentalDocument,rentalDocsPath} from "@/lib/admin/rental-documents";
import {rentalWords,fieldsFor} from "@/lib/admin/rental-document-labels";
import {getQuoteLabels} from "@/lib/admin/quote-labels";
import {rentalText} from "@/lib/admin/rental-labels";
import {PrintButton} from "../../../../print-button";
import {DocumentPhoto} from "@/app/admin/workspace/client-quotes/document-photo";
import {shiftLabel} from "@/app/admin/workspace/client-quotes/document-shifts";
import styles from "./document.module.css";
import {roleLabel,type DocumentAssignment} from "@/app/admin/workspace/client-quotes/document-staff";

export async function RentalPrintDocument({params,language,embedded=false}:{params:Promise<{quoteId:string;documentId:string}>;language:QuotePreviewLanguage;embedded?:boolean}){
 const staff=await requireStaffPage("customers:manage");
 await requireQuoteAccess(staff);
 const {quoteId,documentId}=await params;if(!QUOTE_UUID.test(quoteId)||!QUOTE_UUID.test(documentId))notFound();
 const {data,error}=await staff.client.rpc("admin_rental_document_staff",{p_action:"read",p_quote_id:quoteId,p_id:documentId,p_version:null,p_data:null});
 const d=parseRentalDocument(data);if(error||!d)notFound();
 const q=d.snapshot.quote,s={...q.snapshot,language},t=q.terms,w=rentalWords(language);
 const assignments=(data as {assignments?:DocumentAssignment[]}).assignments??[];
 const uniqueAssignments=assignments.filter((a,i,all)=>all.findIndex(b=>
  b.role===a.role&&b.id===a.id&&b.start===a.start&&b.end===a.end&&b.shift===a.shift&&b.shift_code===a.shift_code
 )===i);
 const printWords={bg:"Печат / Запази като PDF",en:"Print / Save as PDF",el:"Εκτύπωση / PDF",sr:"Štampaj / PDF"};
 const print=printWords[s.language.slice(0,2) as keyof typeof printWords]??printWords.bg;
 const emailWords={bg:"Подготви имейл",en:"Prepare email",el:"Προετοιμασία email",sr:"Pripremi email"};
 const emailLabel=emailWords[s.language.slice(0,2) as keyof typeof emailWords]??emailWords.bg;
 const recipient=s.customer.email?.trim()??"";
 const mail=d.state==="final"&&/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(recipient)
  ?"mailto:"+encodeURIComponent(recipient)+"?subject="+encodeURIComponent(w.types[d.kind]+" · "+d.number):undefined;
 const logo=s.company.logo&&/^[A-Za-z0-9+/]+={0,2}$/.test(s.company.logo)?"data:image/webp;base64,"+s.company.logo:"/images/brand/logo-master.svg";
 const money=(v:string|undefined|null)=>v?Number(v).toLocaleString(s.language,{minimumFractionDigits:2,maximumFractionDigits:2})+" "+t.currency:"—";
 const date=(v:string|undefined)=>{
  if(!v)return "—";
  const [day,time]=v.split("T"),parts=day.split("-");
  return parts.length===3?parts.reverse().join(".")+(time?" "+time:""):v;
 };
 const l=getQuoteLabels(s.language),r=rentalText(s.language);
 const period=t.period&&t.period in r?r[t.period as keyof typeof r]:undefined;
 const machine=s.machine as typeof s.machine & {photo_listing_id?:string;photo_asset_id?:string};
 const photo=machine.photo_listing_id&&machine.photo_asset_id&&QUOTE_UUID.test(machine.photo_listing_id)&&QUOTE_UUID.test(machine.photo_asset_id)
  ? "/api/public-catalog-media/"+machine.photo_listing_id+"/"+machine.photo_asset_id:undefined;
 const address=[s.customer.address,s.customer.postal_code,s.customer.city,s.customer.country].filter(Boolean).join(", ");
 return <main className={styles.page}>
  {!embedded&&<><div className={toolbar.toolbar}><Link className={toolbar.button} href={rentalDocsPath(quoteId)+"/"+documentId}>← {w.back}</Link><div className={styles.buttons}><PrintButton label={print}/>{mail&&<a className={toolbar.button} href={mail}>{emailLabel}</a>}</div></div><DocumentLanguageBar language={language} action={rentalDocsPath(quoteId)+"/"+documentId+"/print"}/></>}
  {d.state==="draft"&&<p role="status">{({bg:"Чернова. Приключете документа преди подготовка на имейл.",en:"Draft. Finalize the document before preparing an email.",el:"Πρόχειρο. Οριστικοποιήστε το έγγραφο πριν την προετοιμασία email.",sr:"Nacrt. Zaključite dokument pre pripreme e-pošte."} as const)[s.language.slice(0,2) as "bg"|"en"|"el"|"sr"]??"Чернова"}</p>}
  <DocumentTextPreview previewId={"rental:"+documentId} key={language} language={language} texts={Object.entries(d.fields).filter(([k])=>!["date","new_end","from_time","to_time","amount","actual_units","extra_units"].includes(k)).map(([,v])=>v)}><article className={styles.sheet}>
   <header className={styles.header}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={logo} alt="STAIGER BG"/>
    <div><h1>{w.types[d.kind]}</h1><p>{d.number} · OFF-{q.number.padStart(6,"0")}{d.state==="draft"?" · "+w.draft:""}</p></div>
   </header>
   <div className={styles.parties}>
    <section className={styles.card}><h2>{w.lessor}</h2><strong>{s.company.name}</strong><p>{s.company.address}</p><p>{s.company.eik} · {s.company.vat}</p><p>{t.lessor_signer||"—"}</p></section>
    <section className={styles.card}><h2>{w.lessee}</h2><strong>{s.customer.legal_name||s.customer.name}</strong><p>{address}</p><p>{[s.customer.registration,s.customer.vat].filter(Boolean).join(" · ")}</p><p>{t.lessee_signer||"—"}</p></section>
   </div>
   <section className={styles.section}><h2>{w.machine}</h2>
    <div className={styles.machine}><DocumentPhoto src={photo} alt={w.machine}/>
     <dl className={styles.facts}><div><dt>{w.machine}</dt><dd>{s.machine.title}</dd></div><div><dt>№</dt><dd>{s.machine.code}</dd></div></dl>
    </div>
    <p>{w.period} · {date(t.start)} — {date(t.end)}{period?" · "+period:""}</p>
    <p>{w.price} · {money(t.rate)}{period?" / "+period:""}</p>
    {d.kind==="contract"&&<dl className={styles.amounts}>
     {[[l.quantity,t.quantity],[l.transport,money(t.transport)],[l.net,money(t.net)],[l.vat,money(t.vat)],[l.total,money(t.total)],[r.deposit,money(t.deposit)]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
   </section>
   {fieldsFor[d.kind].map(k=>d.fields[k]?<section className={styles.section} key={k}><h2>{w.fields[k]}</h2><p className={styles.text}>{["date","new_end","from_time","to_time"].includes(k)?date(d.fields[k]):k==="amount"?money(d.fields[k]):<PreviewText value={d.fields[k]}/>}</p></section>:null)}
   {uniqueAssignments.length>0&&<section className={styles.section}>
    <h2>{({bg:"Отговорни служители",en:"Responsible staff",el:"Υπεύθυνοι",sr:"Odgovorni zaposleni"} as const)[s.language.slice(0,2) as "bg"|"en"|"el"|"sr"]??"Staff"}</h2>
    <dl className={styles.amounts}>{uniqueAssignments.map((a,i)=><div key={i}>
     <dt>{roleLabel(a.role,s.language)}</dt><dd>{a.name}{a.title?" · "+a.title:""}{a.start||a.end?" · "+date(a.start)+" — "+date(a.end):""}{[shiftLabel(a.shift_code,s.language),a.shift].filter(Boolean).map(v=>" · "+v).join("")}</dd>
    </div>)}</dl>
   </section>}
   <footer className={styles.footer}>{!uniqueAssignments.some(a=>a.role==="prepared")&&t.prepared_name&&<p>{w.prepared} · {t.prepared_name}</p>}
   <div className={styles.signatures}><p>{w.lessor} · {t.lessor_signer||"—"}<br/>{w.sign} __________________</p>
    <p>{w.lessee} · {t.lessee_signer||"—"}<br/>{w.sign} __________________</p></div></footer>
  </article></DocumentTextPreview>
 </main>;
}
