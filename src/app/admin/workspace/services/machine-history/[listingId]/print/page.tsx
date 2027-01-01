import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {documentPreviewLanguage} from "@/lib/admin/document-preview-language";
import {serviceDocumentLabel} from "@/lib/admin/service-document-labels";
import {DocumentLanguageBar} from "@/app/admin/ui/document-language-bar";
import {DocumentTextPreview,PreviewText} from "@/app/admin/ui/document-preview";
import {requireServiceAccess} from "@/app/admin/staff/service-access-check";
import Link from "next/link";
import Image from "next/image";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {SERVICE_PATH,UUID,numberLabel,displayDate,categories,type Order} from "../../../model";
import {PrintButton} from "../../../print-button";
import ui from "./history-print.module.css";

export default async function HistoryPrint({params,searchParams}:{params:Promise<{listingId:string}>;searchParams:Promise<{lang?:string}>}){
 const {listingId}=await params;
 if(!UUID.test(listingId))notFound();
 const staff=await requireStaffPage("customers:manage");
 await requireServiceAccess(staff,"orders");
 const {data,error}=await staff.client.rpc("admin_service_machine_history",{p_listing_id:listingId});
 if(error)throw new Error("Сервизната история не е достъпна.");
 const rows=(Array.isArray(data)?data:[]) as Order[];
 const language=documentPreviewLanguage((await searchParams).lang,await getAdminLocale());
 const sl=(v:string)=>serviceDocumentLabel(v,language);
 const texts=rows.flatMap(o=>[o.details.symptoms,o.details.diagnosis,o.details.work,o.details.parts,o.details.notes,...(o.checklist??[]).flatMap(c=>[c.label,c.note])]);
 return <main className={ui.page}>
  <div className={ui.tools}><Link href={SERVICE_PATH+"/machine-history/"+listingId}>← {sl("Към историята")}</Link><PrintButton label={sl("Печат / Запази като PDF")}/></div>
  <DocumentLanguageBar language={language} action={SERVICE_PATH+"/machine-history/"+listingId+"/print"}/><DocumentTextPreview previewId={"history:"+listingId} key={language} language={language} texts={texts}><article className={ui.paper}>
   <header className={ui.header}>
    <Image src="/images/brand/logo-master.svg" alt="STAIGER BG" width={140} height={50}/>
    <div><h1>{sl("Сервизна история на машина")}</h1><p>STAIGER BG · {sl("Архив на приключените обслужвания")}</p></div>
   </header>
   <section><h2>{sl("Машина")}</h2>
    <p>{rows[0]?rows[0].machine_name+" · "+rows[0].machine_code:sl("Каталожен идентификатор")+" · "+listingId}</p>
    <p>{sl("Издадено на")} {new Intl.DateTimeFormat(language,{timeZone:"Europe/Sofia",dateStyle:"long"}).format(new Date())}</p>
   </section>
   {!rows.length&&<section><p>{sl("Няма приключени обслужвания.")}</p></section>}
   {rows.map(o=><section className={ui.entry} key={o.id}>
    <h2>{numberLabel(o.number)} · {sl(categories[o.details.category as keyof typeof categories]||"Обслужване")}</h2>
    <p><strong>{sl("Приключено")}</strong> · {displayDate(o.details.actual_end)}</p>
    {([["Заявка",o.details.symptoms],["Диагноза",o.details.diagnosis],["Извършена работа",o.details.work],["Части и консумативи",o.details.parts],["Бележки",o.details.notes]]).map(([label,value])=>
     value?<p className={ui.notes} key={label}><strong>{sl(label)}</strong> · <PreviewText value={value}/></p>:null)}
    {!!o.checklist?.length&&<table><thead><tr><th>{sl("Дейност")}</th><th>{sl("Изпълнител")}</th><th>{sl("Дата")}</th><th>{sl("Резултат")}</th></tr></thead>
     <tbody>{o.checklist.map((c,i)=><tr key={i}><td><PreviewText value={c.label}/></td><td>{c.technician_name||"—"}</td><td>{c.date?c.date.split("-").reverse().join("."):"—"}</td><td>{c.note?<PreviewText value={c.note}/>:"—"}</td></tr>)}</tbody></table>}
    {!!o.technicians?.length&&<p><strong>{sl("Екип")}</strong> · {o.technicians.map(t=>t.name).join(", ")}</p>}
   </section>)}
   <footer>STAIGER BG · {sl("Сервизна документация")}</footer>
  </article></DocumentTextPreview>
 </main>;
}