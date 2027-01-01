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
import {SERVICE_PATH,UUID,modes,states,categories,numberLabel,displayDate,type Order} from "../../model";
import {shiftLabel} from "@/app/admin/workspace/client-quotes/document-shifts";
import {PrintButton} from "../../print-button";
import ui from "../../service.module.css";
export default async function PrintService({params,searchParams}:{params:Promise<{orderId:string}>;searchParams:Promise<{lang?:string}>}){
 const {orderId}=await params;
 if(!UUID.test(orderId))notFound();
 const staff=await requireStaffPage("customers:manage");
 await requireServiceAccess(staff,"orders");
 const {data,error}=await staff.client.rpc("admin_service_workspace",{p_action:"read",p_id:orderId,p_version:null,p_data:{}});
 if(error||!data?.id)notFound();
 const o=data as Order,d=o.details;
 const language=documentPreviewLanguage((await searchParams).lang,await getAdminLocale());
 const sl=(v:string)=>serviceDocumentLabel(v,language);
 const texts=[d.symptoms,d.diagnosis,d.work,d.parts,d.notes,d.location,d.contact,...(o.checklist??[]).flatMap(c=>[c.label,c.note]),...(o.technicians??[]).map(t=>t.note)];
 const fields=[["Заявка",d.symptoms],["Диагноза",d.diagnosis],["Извършена работа",d.work],["Части и консумативи",d.parts],["Бележки",d.notes]];
 return <main className={ui.printPage}><div className={ui.tools+" "+ui.heading}>
  <Link href={SERVICE_PATH+"/"+o.id}>← {sl("Назад")}</Link><PrintButton label={sl("Печат / Запази като PDF")}/></div>
  <DocumentLanguageBar language={language} action={SERVICE_PATH+"/"+orderId+"/print"}/><DocumentTextPreview previewId={"service:"+orderId} key={language} language={language} texts={texts}><article className={ui.paper}><header className={ui.heading}><Image src="/images/brand/logo-master.svg" alt="STAIGER BG" width={125} height={44}/><div><h1>{sl("Сервизен отчет")}</h1>{numberLabel(o.number)} · {sl(states[o.state])}</div></header>
   <section><h2>{sl("Основни данни")}</h2><p>{o.ownership==="internal"?sl("Собственост"):sl("Клиент")} · {o.customer_name}</p><p>{sl("Машина")} · {o.machine_name} · {o.machine_code}</p><p>{sl(modes[o.mode])} · {sl(categories[d.category as keyof typeof categories]??"Друго")}</p>
    {d.location&&<p>{sl("Обект")} · <PreviewText value={d.location}/></p>}{d.contact&&<p>{sl("Контакт")} · <PreviewText value={d.contact}/></p>}</section>
   <section><h2>{sl("Период")}</h2><p>{sl("Планиран")} · {displayDate(d.planned_start)} — {displayDate(d.planned_end)}</p><p>{sl("Реален")} · {displayDate(d.actual_start)} — {displayDate(d.actual_end)}</p></section>
   {fields.map(([label,value])=>value?<section key={label}><h2>{sl(label)}</h2><p className={ui.text}><PreviewText value={value}/></p></section>:null)}
   {!!o.checklist?.length&&<section><h2>{sl("Сервизен чек")}</h2>
    <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}><thead><tr>{["Дейност","Изпълнено","Дата","Резултат / бележка"].map(v=><th key={v} style={{textAlign:"left",borderBottom:"1px solid #777",padding:6}}>{sl(v)}</th>)}</tr></thead>
    <tbody>{o.checklist.map((c,i)=><tr key={i}><td style={{padding:6,borderBottom:"1px solid #ccc"}}><PreviewText value={c.label}/>{c.technician_name&&<div>{sl("Изпълнител")} · {c.technician_name}</div>}</td>
     <td style={{padding:6,borderBottom:"1px solid #ccc"}}>{c.done?"☑":"☐"}</td>
     <td style={{padding:6,borderBottom:"1px solid #ccc"}}>{c.date?c.date.split("-").reverse().join("."):"________"}</td>
     <td style={{padding:6,borderBottom:"1px solid #ccc"}}>{c.note?<PreviewText value={c.note}/>:"________"}</td></tr>)}</tbody></table>
   </section>}
   {!!o.technicians?.length&&<section><h2>{sl("Екип")}</h2>{o.technicians.map(t=><p key={t.id}>{t.role==="lead"?sl("Водещ техник"):sl("Техник")} · {t.name} · {t.title} · {shiftLabel(t.shift,language)} {t.start&&displayDate(t.start)+" — "+displayDate(t.end)} <PreviewText value={t.note}/></p>)}</section>}
   <section><p>{sl("Изпълнил")} ____________________ &nbsp; {sl("Приел")} ____________________</p></section>
  </article></DocumentTextPreview></main>;
}
