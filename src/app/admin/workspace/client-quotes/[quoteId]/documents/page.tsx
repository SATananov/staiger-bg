import Link from "next/link";
import {randomUUID} from "node:crypto";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {QUOTE_UUID,QUOTE_PATH,parseQuote} from "@/lib/admin/client-quote";
import {RENTAL_KINDS,rentalDocsPath,type RentalKind} from "@/lib/admin/rental-documents";
import {rentalWords} from "@/lib/admin/rental-document-labels";
import {bundleWords} from "@/lib/admin/rental-workspace-labels";
import {AdminFrame,Feedback,adminStyles as styles} from "@/app/admin/admin-ui";
import {ConfirmForm} from "@/app/admin/staff/confirm-form";
import {PendingButton} from "@/app/admin/staff/pending-button";
import {deleteWords} from "@/lib/admin/rental-delete-labels";
import {deleteRentalDocument} from "./delete-actions";
import {createRentalBundle} from "./bundle-actions";
import view from "./workspace.module.css";

export default async function Documents({params,searchParams}:{params:Promise<{quoteId:string}>;searchParams:Promise<{error?:string;created?:string;deleted?:string}>}){
 const staff=await requireStaffPage("customers:manage");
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
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href={QUOTE_PATH+"/"+quoteId}>← {w.back}</Link>
  <h1>{w.title}</h1>
  <header className={view.summary}>
   <strong>OFF-{q.number} · {q.snapshot.machine.title}</strong>
   <span>{q.snapshot.customer.legal_name||q.snapshot.customer.name} · {q.snapshot.machine.code}</span>
   {q.terms.start&&q.terms.end&&<span>{q.terms.start.replace("T"," ")} — {q.terms.end.replace("T"," ")}</span>}
  </header>
  {query.error&&<Feedback>{query.error==="delete"||query.error==="conflict"?del.failed:b.failed}</Feedback>}
  {query.created&&<Feedback ok>{b.created}</Feedback>}{query.deleted&&<Feedback ok>{del.deleted}</Feedback>}
  <form action={createRentalBundle} className={view.panel}>
   <input type="hidden" name="quote_id" value={quoteId}/>
   <input type="hidden" name="request_id" value={randomUUID()}/>
   <h2>{b.bundle}</h2><p>{b.intro}</p>
   {[common,RENTAL_KINDS.filter(k=>!common.includes(k))].map((group,i)=><fieldset className={view.group} key={i}>
    <legend>{i===0?b.standard:b.extra}</legend>
    <div className={view.grid}>{group.map(k=><label className={view.card} key={k}>
     <input type="checkbox" name="kind" value={k} defaultChecked={k==="contract"||k==="handover"}/>
     <span>{w.types[k]}</span>
    </label>)}</div>
   </fieldset>)}
   <button className={styles.button}>{b.create}</button>
  </form>
  <section className={view.panel}>
   <h2>{b.existing}</h2>
   {docs.length?<>
    <p>{b.select} · {b.limit}</p>
    <form id="bundle-preview" method="get" action={path+"/bundle/print"}/>
    <div className={view.rows}>{docs.filter(d=>QUOTE_UUID.test(d.id)).map(d=><div className={view.row} key={d.id}>
     <label><input form="bundle-preview" type="checkbox" name="doc" value={d.id}/> <strong>{w.types[d.kind]??d.kind} · {d.number}</strong></label>
     <span className={view.badge}>{d.state==="draft"?w.draft:w.final}</span>
     <Link href={path+"/"+d.id}>{b.edit}</Link>
     <Link href={path+"/"+d.id+"/print"} target="_blank">{w.print}</Link>
     {(d.state==="draft"||staff.roles.includes("owner"))&&<div>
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
     </div>}
    </div>)}</div>
    <button form="bundle-preview" className={styles.secondary}>{b.preview}</button>
   </>:<p>{b.empty}</p>}
  </section>
 </AdminFrame>;
}
