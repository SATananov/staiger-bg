import {requireQuoteAccess} from "@/app/admin/staff/quote-access-check";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {QUOTE_UUID,parseQuote} from "@/lib/admin/client-quote";
import {rentalDocsPath} from "@/lib/admin/rental-documents";
import {bundleWords} from "@/lib/admin/rental-workspace-labels";
import {PrintButton} from "../../../../print-button";
import {RentalPrintDocument} from "../../[documentId]/print/render-document";
import {documentPreviewLanguage,documentLocale} from "@/lib/admin/document-preview-language";
import {DocumentLanguageBar} from "@/app/admin/ui/document-language-bar";
import view from "./bundle-print.module.css";
import toolbar from "@/app/admin/workspace/client-quotes/print-toolbar.module.css";

export default async function BundlePrint({params,searchParams}:{params:Promise<{quoteId:string}>;searchParams:Promise<{doc?:string|string[];lang?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 await requireQuoteAccess(staff);
 const {quoteId}=await params,query=await searchParams;
 if(!QUOTE_UUID.test(quoteId))notFound();
 const language=documentPreviewLanguage(query.lang,await getAdminLocale()),w=bundleWords(documentLocale(language)),path=rentalDocsPath(quoteId);
 const ids=typeof query.doc==="string"?[query.doc]:query.doc??[];
 if(!ids.length||ids.length>20||new Set(ids).size!==ids.length||ids.some(id=>!QUOTE_UUID.test(id)))
  return <main className={view.toolbar}><Link href={path}>← {w.back}</Link><p>{w.limit}</p></main>;
 const [list,quote]=await Promise.all([
  staff.client.rpc("admin_rental_document",{p_action:"list",p_quote_id:quoteId,p_id:null,p_version:null,p_data:null}),
  staff.client.rpc("admin_client_quote_rental",{p_action:"read",p_id:quoteId,p_version:null,p_data:null})
 ]);
 const q=parseQuote(quote.data);
 if(list.error||quote.error||!q||!Array.isArray(list.data))notFound();
 const docs=list.data as {id:string;state:string}[];
 const chosen=ids.map(id=>docs.find(d=>d.id===id));
 if(chosen.some(d=>!d))notFound();
 const finalized=chosen.every(d=>d?.state==="final");
 const email=q.snapshot.customer.email?.trim()??"";
 const mail=finalized&&/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)
  ?"mailto:"+encodeURIComponent(email)+"?subject="+encodeURIComponent("OFF-"+q.number)+"&body="+encodeURIComponent(w.attach):undefined;
 return <div className={view.bundle}>
  <div className={toolbar.toolbar+" "+view.toolbar}><Link className={toolbar.button} href={path}>← {w.back}</Link><PrintButton label={w.print}/>{mail&&<a href={mail}>{w.email}</a>}
   <p>{finalized?w.attach:w.draftWarning}</p></div>
  <DocumentLanguageBar language={language} action={path+"/bundle/print"} ids={ids}/>
  {ids.map(id=><section className={view.item} key={id}><RentalPrintDocument params={Promise.resolve({quoteId,documentId:id})} language={language} embedded/></section>)}
 </div>;
}
