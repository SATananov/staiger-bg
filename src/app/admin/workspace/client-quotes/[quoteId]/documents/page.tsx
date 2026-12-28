import {requireQuoteAccess} from "@/app/admin/staff/quote-access-check";
import Link from "next/link";
import {randomUUID} from "node:crypto";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {QUOTE_UUID,QUOTE_PATH,parseQuote} from "@/lib/admin/client-quote";
import {RENTAL_KINDS,rentalDocsPath,type RentalKind} from "@/lib/admin/rental-documents";
import {rentalWords} from "@/lib/admin/rental-document-labels";
import {bundleWords} from "@/lib/admin/rental-workspace-labels";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {ConfirmForm} from "@/app/admin/staff/confirm-form";
import {PendingButton} from "@/app/admin/staff/pending-button";
import {deleteWords} from "@/lib/admin/rental-delete-labels";
import {deleteRentalDocument} from "./delete-actions";
import {createRentalBundle} from "./bundle-actions";
import {QuotePhoto} from "../../quote-photo";
import view from "./document-center-v2.module.css";

export default async function Documents({params,searchParams}:{params:Promise<{quoteId:string}>;searchParams:Promise<{error?:string;created?:string;deleted?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 const access=await requireQuoteAccess(staff);
 const {quoteId}=await params;
 if(!QUOTE_UUID.test(quoteId))return <AdminFrame signedIn staff={staff}><Link href={QUOTE_PATH}>←</Link></AdminFrame>;
 const [locale,query,list,quote]=await Promise.all([
  getAdminLocale(),searchParams,
  staff.client.rpc("admin_rental_document",{p_action:"list",p_quote_id:quoteId,p_id:null,p_version:null,p_data:null}),
  staff.client.rpc("admin_client_quote_rental",{p_action:"read",p_id:quoteId,p_version:null,p_data:null})
 ]);
 const w=rentalWords(locale),b=bundleWords(locale),del=deleteWords(locale),path=rentalDocsPath(quoteId),q=parseQuote(quote.data);
 if(list.error||quote.error||!q||!Array.isArray(list.data))return <AdminFrame signedIn staff={staff}><Feedback>{w.error}</Feedback><Link href={QUOTE_PATH+"/"+quoteId}>{w.back}</Link></AdminFrame>;
 const docs=list.data as {id:string;number:string;kind:RentalKind;state:"draft"|"final";version:number}[];
 const common:RentalKind[]=["contract","handover","return","transport","settlement"];
 const machine=q.snapshot.machine as typeof q.snapshot.machine & {photo_listing_id?:string;photo_asset_id?:string};
 const photo=machine.photo_listing_id&&machine.photo_asset_id&&QUOTE_UUID.test(machine.photo_listing_id)&&QUOTE_UUID.test(machine.photo_asset_id)
  ?"/api/public-catalog-media/"+machine.photo_listing_id+"/"+machine.photo_asset_id:undefined;
 const labels={
  bg:{quote:"Към офертата",new:"Подготви документи",extra:"Допълнителни документи",common:"Основни документи",empty:"Все още няма създадени документи.",period:"Период на наема",client:"Клиент",machine:"Машина",select:"Изберете документи за създаване на чернови.",count:"Документи"},
  en:{quote:"Back to quotation",new:"Prepare documents",extra:"Additional documents",common:"Common documents",empty:"No documents created yet.",period:"Rental period",client:"Customer",machine:"Machine",select:"Select documents to create as drafts.",count:"Documents"},
  el:{quote:"Πίσω στην προσφορά",new:"Προετοιμασία εγγράφων",extra:"Πρόσθετα έγγραφα",common:"Συνήθη έγγραφα",empty:"Δεν υπάρχουν ακόμη έγγραφα.",period:"Περίοδος μίσθωσης",client:"Πελάτης",machine:"Μηχάνημα",select:"Επιλέξτε έγγραφα για πρόχειρα.",count:"Έγγραφα"},
  sr:{quote:"Nazad na ponudu",new:"Pripremi dokumente",extra:"Dodatni dokumenti",common:"Uobičajeni dokumenti",empty:"Još nema dokumenata.",period:"Period zakupa",client:"Klijent",machine:"Mašina",select:"Izaberite dokumente za izradu nacrta.",count:"Dokumenti"}
 }[locale];
 const date=(v:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(v);return m?m[3]+"."+m[2]+"."+m[1]+(m[4]?" "+m[4]:""):v;};
 const pick=(k:RentalKind)=><label className={view.pick} key={k}>
   <input type="checkbox" name="kind" value={k} defaultChecked={docs.length===0&&(k==="contract"||k==="handover")}/>
   <span>{w.types[k]}</span>
 </label>;
 const create=<section className={view.panel}>
  <div className={view.sectionHead}><div><h2>{labels.new}</h2><p>{labels.select}</p></div></div>
  <form action={createRentalBundle}>
   <input type="hidden" name="quote_id" value={quoteId}/>
   <input type="hidden" name="request_id" value={randomUUID()}/>
   <fieldset className={view.group}><legend>{labels.common}</legend>
    <div className={view.grid}>{common.map(pick)}</div>
   </fieldset>
   <details className={view.more}><summary>{labels.extra}</summary>
    <fieldset className={view.group} aria-label={labels.extra}>
     <div className={view.grid}>{RENTAL_KINDS.filter(k=>!common.includes(k)).map(pick)}</div>
    </fieldset>
   </details>
   <div className={view.footer}><button className={view.primary}>{b.create}</button></div>
  </form>
 </section>;
 const existing=<section className={view.panel}>
  <div className={view.sectionHead}><h2>{b.existing}</h2><span className={view.count}>{docs.length}</span></div>
  {docs.length?<>
   <p>{b.select} · {b.limit}</p>
   <form id="bundle-preview" method="get" action={path+"/bundle/print"}/>
   <div className={view.rows}>{docs.filter(d=>QUOTE_UUID.test(d.id)).map(d=><div className={view.row} key={d.id}>
    <label className={view.docName}><input form="bundle-preview" type="checkbox" name="doc" value={d.id}/>
     <span><strong>{w.types[d.kind]??d.kind}</strong><small>{d.number}</small></span></label>
    <span className={view.badge+" "+(d.state==="final"?view.final:"")}>{d.state==="draft"?w.draft:w.final}</span>
    <Link className={view.open} href={path+"/"+d.id}>{b.edit}</Link>
    <Link className={view.print} href={path+"/"+d.id+"/print"} target="_blank">{w.print}</Link>
     {access.docDelete&&(d.state==="draft"||staff.roles.includes("owner"))&&<details className={view.more}><summary>{del.delete}</summary><div>
      {d.state==="final"&&<details><summary>{del.final}</summary><p>{del.warning}</p>
       <ConfirmForm action={deleteRentalDocument} message={del.confirm}>
        <input type="hidden" name="quote_id" value={quoteId}/><input type="hidden" name="id" value={d.id}/>
        <input type="hidden" name="version" value={d.version}/>
        <label>{del.number} ({d.number}) <input name="number" required inputMode="numeric" pattern="[0-9]+"/></label>
        <PendingButton secondary>{del.delete}</PendingButton>
       </ConfirmForm>
      </details>}
      {d.state==="draft"&&<ConfirmForm action={deleteRentalDocument} message={del.confirm}>
       <input type="hidden" name="quote_id" value={quoteId}/><input type="hidden" name="id" value={d.id}/>
       <input type="hidden" name="version" value={d.version}/><input type="hidden" name="number" value={d.number}/>
       <PendingButton secondary>{del.delete}</PendingButton>
      </ConfirmForm>}
     </div></details>}
   </div>)}</div>
   <div className={view.footer}><button form="bundle-preview" className={view.print}>{b.preview}</button></div>
  </>:<p>{labels.empty}</p>}
 </section>;
 return <AdminFrame signedIn staff={staff}>
  <main className={view.page}>
   <nav className={view.crumb}><Link href={QUOTE_PATH}>{({bg:"Клиентски оферти",en:"Customer quotations",el:"Προσφορές πελατών",sr:"Ponude klijentima"} as const)[locale]}</Link>
    <span>/</span><span>{w.title}</span></nav>
   <header className={view.hero}>
    <QuotePhoto src={photo} alt={machine.title||labels.machine}/>
    <div className={view.identity}><span className={view.eyebrow}>OFF-{q.number}</span>
     <h1>{w.title}</h1><p>{machine.title} · {machine.code}</p></div>
    <Link className={view.print} href={QUOTE_PATH+"/"+quoteId}>← {labels.quote}</Link>
   </header>
   <div className={view.facts}>
    <div><span>{labels.client}</span><strong>{q.snapshot.customer.legal_name||q.snapshot.customer.name}</strong></div>
    {q.terms.start&&q.terms.end&&<div><span>{labels.period}</span><strong>{date(q.terms.start)} — {date(q.terms.end)}</strong></div>}
   </div>
   {query.error&&<Feedback>{query.error==="delete"||query.error==="conflict"?del.failed:b.failed}</Feedback>}
   {query.created&&<Feedback ok>{b.created}</Feedback>}{query.deleted&&<Feedback ok>{del.deleted}</Feedback>}
   {docs.length?existing:null}
   {access.docManage&&create}
   {!docs.length&&existing}
  </main>
 </AdminFrame>;
}
