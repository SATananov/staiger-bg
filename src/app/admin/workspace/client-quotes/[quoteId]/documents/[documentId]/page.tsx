import {requireQuoteAccess} from "@/app/admin/staff/quote-access-check";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {QUOTE_UUID,QUOTE_PATH} from "@/lib/admin/client-quote";
import {parseRentalDocument,rentalDocsPath,type RentalField} from "@/lib/admin/rental-documents";
import {rentalWords,fieldsFor} from "@/lib/admin/rental-document-labels";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {DateTimeField} from "../../../date-time-field";
import {rentalDocumentAction} from "../actions";
import ui from "./editor.module.css";
import {DocumentStaffFields} from "@/app/admin/workspace/client-quotes/document-staff-fields";
import type {DirectoryPerson,DocumentAssignment} from "@/app/admin/workspace/client-quotes/document-staff";
import {DocumentPresetField} from "./document-preset-field";

export default async function DocumentEditor({params,searchParams}:{params:Promise<{quoteId:string;documentId:string}>;searchParams:Promise<{error?:string;saved?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 const access=await requireQuoteAccess(staff);
 const {quoteId,documentId}=await params;if(!QUOTE_UUID.test(quoteId)||!QUOTE_UUID.test(documentId))notFound();
 const [locale,query,result,directory]=await Promise.all([getAdminLocale(),searchParams,staff.client.rpc("admin_rental_document_staff",{p_action:"read",p_quote_id:quoteId,p_id:documentId,p_version:null,p_data:null}),staff.client.rpc("admin_document_staff_directory")]);
 const d=parseRentalDocument(result.data);if(result.error||!d)notFound();
 const w=rentalWords(locale),q=d.snapshot.quote,s=q.snapshot,path=rentalDocsPath(quoteId);
 const initial=(result.data as {assignments?:DocumentAssignment[]}).assignments??[];
 const people=(Array.isArray(directory.data)?directory.data:[]) as DirectoryPerson[];
 const words={
  bg:{directoryError:"Списъкът със служители не е достъпен. Обновете страницата преди запис.",back:"Към документите",parties:"Страни и машина",details:"Данни за документа",terms:"Условия и бележки",saved:"Промените са запазени.",preview:"Прегледът показва последно запазените данни.",finalize:"Приключване",locked:"Приключването заключва запазения документ.",quote:"Към офертата"},
  en:{directoryError:"Staff directory unavailable. Refresh before saving.",back:"Back to documents",parties:"Parties and machine",details:"Document details",terms:"Terms and notes",saved:"Changes saved.",preview:"Preview shows the last saved data.",finalize:"Finalization",locked:"Finalization locks the saved document.",quote:"Back to quotation"},
  el:{directoryError:"Ο κατάλογος δεν είναι διαθέσιμος.",back:"Πίσω στα έγγραφα",parties:"Μέρη και μηχάνημα",details:"Στοιχεία εγγράφου",terms:"Όροι και σημειώσεις",saved:"Οι αλλαγές αποθηκεύτηκαν.",preview:"Η προεπισκόπηση δείχνει τα αποθηκευμένα στοιχεία.",finalize:"Οριστικοποίηση",locked:"Η οριστικοποίηση κλειδώνει το έγγραφο.",quote:"Πίσω στην προσφορά"},
  sr:{directoryError:"Imenik nije dostupan.",back:"Nazad na dokumente",parties:"Strane i mašina",details:"Podaci dokumenta",terms:"Uslovi i napomene",saved:"Izmene su sačuvane.",preview:"Pregled prikazuje poslednje sačuvane podatke.",finalize:"Zaključivanje",locked:"Zaključivanje zaključava sačuvani dokument.",quote:"Nazad na ponudu"}
 }[locale];
 const hidden=(action:string)=><><input type="hidden" name="quote_id" value={quoteId}/><input type="hidden" name="id" value={d.id}/><input type="hidden" name="version" value={d.version}/><input type="hidden" name="action" value={action}/></>;
 const dateFields:RentalField[]=["date","new_end","from_time","to_time"];
 const terms:RentalField[]=["clauses","payment","insurance","notes"];
 const field=(k:RentalField)=>k==="fuel"||k==="condition"?
  <DocumentPresetField key={k} name={k} label={w.fields[k]} initial={d.fields[k]??""} locale={locale} documentLanguage={s.language}/>:dateFields.includes(k)?
  <div className={ui.field} key={k}><DateTimeField name={k} label={w.fields[k]} locale={locale} initial={d.fields[k]??""} dateOnly={k==="date"}/></div>:
  <label className={ui.field} key={k}><span>{w.fields[k]}</span>
   {["actual_units","extra_units","amount","meter","location","contact","fuel","replacement","carrier"].includes(k)?
    <input name={k} maxLength={8000} defaultValue={d.fields[k]??""} inputMode={["actual_units","extra_units","amount"].includes(k)?"decimal":undefined}/>:
    <textarea name={k} rows={k==="clauses"?6:3} maxLength={8000} defaultValue={d.fields[k]??(k==="clauses"?rentalWords(s.language).clauses:"")}/>}
  </label>;
 const details=fieldsFor[d.kind].filter(k=>!terms.includes(k));
 const conditions=fieldsFor[d.kind].filter(k=>terms.includes(k));
 return <AdminFrame signedIn staff={staff}><main className={ui.page}>
  <nav className={ui.crumb}><Link href={path}>← {words.back}</Link><span>/</span><span>{d.number}</span></nav>
  <header className={ui.hero}>
   <div><span className={ui.eyebrow}>OFF-{q.number}</span><h1>{w.types[d.kind]} · {d.number}</h1>
    <span className={ui.badge}>{d.state==="draft"?w.draft:w.final}</span></div>
   <div className={ui.actions}><Link className={ui.secondary} href={QUOTE_PATH+"/"+quoteId}>{words.quote}</Link>
    <Link className={ui.secondary} href={path+"/"+d.id+"/print"} target="_blank">{w.print}</Link></div>
  </header>
  {directory.error&&d.state==="draft"&&<Feedback>{words.directoryError}</Feedback>}{query.error&&<Feedback>{w.error}</Feedback>}{query.saved&&<Feedback ok>{words.saved}</Feedback>}
  <section className={ui.panel}><h2>{words.parties}</h2><dl className={ui.facts}>
   {[[w.lessor,s.company.name],[w.lessee,s.customer.legal_name||s.customer.name],[w.machine,s.machine.title+" · "+s.machine.code],[w.prepared,q.terms.prepared_name||"—"]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl></section>
  {d.state==="draft"&&<>
   {access.docManage&&<form action={rentalDocumentAction} className={ui.editor}>
    {hidden("save")}
    {details.length>0&&<section className={ui.panel}><h2>{words.details}</h2><div className={ui.grid}>{details.map(field)}</div></section>}
    {conditions.length>0&&<section className={ui.panel}><h2>{words.terms}</h2>
     <div className={ui.stack}>{conditions.map(field)}</div></section>}
    <DocumentStaffFields kind={d.kind} locale={locale} directory={people} initial={initial} currentUser={staff.userId} periodStart={q.terms.start??""} periodEnd={q.terms.end??""} readOnly={!!directory.error}/>
    <div className={ui.dock}><button className={ui.primary} disabled={!!directory.error}>{w.save}</button><span>{words.preview}</span></div>
   </form>}
   {access.docFinalize&&<form action={rentalDocumentAction} className={ui.panel}>{hidden("finalize")}
    <h2>{words.finalize}</h2><p>{words.locked} {words.preview}</p>
    <p>{({bg:"Запазете редакциите преди приключване.",en:"Save your edits before finalizing.",el:"Αποθηκεύστε τις αλλαγές πριν την οριστικοποίηση.",sr:"Sačuvajte izmene pre zaključivanja."} as const)[locale]}</p>
    <label className={ui.confirmFinalize}><input type="checkbox" name="confirm_finalize" value="yes" required/>
     {({bg:"Потвърждавам приключването на запазения документ",en:"I confirm finalizing the saved document",el:"Επιβεβαιώνω την οριστικοποίηση του αποθηκευμένου εγγράφου",sr:"Potvrđujem zaključivanje sačuvanog dokumenta"} as const)[locale]}
    </label><button className={ui.secondary}>{w.finalize}</button>
   </form>}
  </>}
 </main></AdminFrame>;
}
