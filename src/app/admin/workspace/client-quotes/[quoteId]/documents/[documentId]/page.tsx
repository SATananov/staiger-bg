import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {QUOTE_UUID} from "@/lib/admin/client-quote";
import {parseRentalDocument,rentalDocsPath} from "@/lib/admin/rental-documents";
import {rentalWords,fieldsFor} from "@/lib/admin/rental-document-labels";
import {AdminFrame,Feedback,adminStyles as styles} from "@/app/admin/admin-ui";
import {DateTimeField} from "../../../date-time-field";
import {rentalDocumentAction} from "../actions";

export default async function DocumentEditor({params,searchParams}:{params:Promise<{quoteId:string;documentId:string}>;searchParams:Promise<{error?:string;saved?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 const {quoteId,documentId}=await params;if(!QUOTE_UUID.test(quoteId)||!QUOTE_UUID.test(documentId))notFound();
 const [locale,query,result]=await Promise.all([getAdminLocale(),searchParams,staff.client.rpc("admin_rental_document",{p_action:"read",p_quote_id:quoteId,p_id:documentId,p_version:null,p_data:null})]);
 const d=parseRentalDocument(result.data);if(result.error||!d)notFound();
 const w=rentalWords(locale),q=d.snapshot.quote,s=q.snapshot,path=rentalDocsPath(quoteId);
 const hidden=(action:string)=><><input type="hidden" name="quote_id" value={quoteId}/><input type="hidden" name="id" value={d.id}/><input type="hidden" name="version" value={d.version}/><input type="hidden" name="action" value={action}/></>;
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href={path}>{w.back}</Link>
  <h1>{w.types[d.kind]} · {d.number}</h1><p>{d.state==="draft"?w.draft:w.final}</p>
  {query.error&&<Feedback>{w.error}</Feedback>}{query.saved&&<Feedback ok>{w.save} ✓</Feedback>}
  <p><Link className={styles.secondary} href={path+"/"+d.id+"/print"} target="_blank">{w.print}</Link></p>
  <section className={styles.section}>
   <p><strong>{w.lessor}</strong> · {s.company.name}</p>
   <p><strong>{w.lessee}</strong> · {s.customer.legal_name||s.customer.name}</p>
   <p><strong>{w.machine}</strong> · {s.machine.title} · {s.machine.code}</p>
   <p><strong>{w.prepared}</strong> · {q.terms.prepared_name||"—"}</p>
  </section>
  {d.state==="draft"&&<>
   <form action={rentalDocumentAction} className={styles.form}>
    {hidden("save")}
    {fieldsFor[d.kind].map(k=>["date","new_end","from_time","to_time"].includes(k)?
     <DateTimeField key={k} name={k} label={w.fields[k]} locale={locale} initial={d.fields[k]??""} dateOnly={k==="date"}/>:
     <label className={styles.field} key={k}>{w.fields[k]}
      <textarea name={k} inputMode={["actual_units","extra_units","amount"].includes(k)?"decimal":undefined} rows={k==="clauses"?8:3} maxLength={8000} defaultValue={d.fields[k]??(k==="clauses"?rentalWords(s.language).clauses:"")}/>
     </label>)}
    <button className={styles.button}>{w.save}</button>
   </form>
   <form action={rentalDocumentAction} className={styles.section}>{hidden("finalize")}<p>{w.review}</p><button className={styles.secondary}>{w.finalize}</button></form>
  </>}
 </AdminFrame>;
}
