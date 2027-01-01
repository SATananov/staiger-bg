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
import {SERVICE_PATH,UUID,modes,categories,numberLabel,displayDate,type Order} from "../../model";
import {PrintButton} from "../../print-button";
import ui from "./work-sheet.module.css";

export default async function WorkSheet({params,searchParams}:{params:Promise<{orderId:string}>;searchParams:Promise<{lang?:string}>}){
 const {orderId}=await params;
 if(!UUID.test(orderId))notFound();
 const staff=await requireStaffPage("customers:manage");
 await requireServiceAccess(staff,"orders");
 const {data,error}=await staff.client.rpc("admin_service_workspace",{
  p_action:"read",p_id:orderId,p_version:null,p_data:{}
 });
 if(error||!data?.id)notFound();
 const o=data as Order,d=o.details;
 const tasks=o.checklist??[];
 const language=documentPreviewLanguage((await searchParams).lang,await getAdminLocale());
 const sl=(v:string)=>serviceDocumentLabel(v,language);
 const texts=[d.symptoms,d.location,...tasks.map(t=>t.label)];

 return <main className={ui.page}>
  <div className={ui.tools}>
   <Link href={SERVICE_PATH+"/"+o.id}>← {sl("Към поръчката")}</Link>
   <PrintButton label={sl("Печат / Запази като PDF")}/>
  </div>
  <DocumentLanguageBar language={language} action={SERVICE_PATH+"/"+orderId+"/work-sheet"}/><DocumentTextPreview previewId={"worksheet:"+orderId} key={language} language={language} texts={texts}><article className={ui.paper}>
   <header className={ui.header}>
    <Image src="/images/brand/logo-master.svg" alt="STAIGER BG" width={125} height={44}/>
    <div><h1>{sl("Сервизен работен лист")}</h1><strong>{numberLabel(o.number)}</strong></div>
   </header>

   <section>
    <h2>{sl("Данни за поръчката")}</h2>
    <dl className={ui.facts}>
     <div><dt>{sl("Клиент / собственик")}</dt><dd>{o.customer_name}</dd></div>
     <div><dt>{sl("Машина")}</dt><dd>{o.machine_name}</dd></div>
     <div><dt>{sl("Код / сериен номер")}</dt><dd>{o.machine_code}</dd></div>
     <div><dt>{sl("Вид сервиз")}</dt><dd>{sl(modes[o.mode])}</dd></div>
     <div><dt>{sl("Вид работа")}</dt><dd>{sl(categories[d.category as keyof typeof categories]??"Друго")||"—"}</dd></div>
     <div><dt>{sl("Обект")}</dt><dd>{d.location?<PreviewText value={d.location}/>:"________________"}</dd></div>
    </dl>
    {d.planned_start&&<p>{sl("Планирано начало")} · {displayDate(d.planned_start)}</p>}
    {d.symptoms&&<p className={ui.notes}>{sl("Заявка")} · <PreviewText value={d.symptoms}/></p>}
   </section>

   <section>
    <h2>{sl("Зададени проверки и дейности")}</h2>
    <p>{sl("Отбележете изпълнените дейности. Запишете датата и резултата.")}</p>
    <table className={ui.table}>
     <thead><tr><th>{sl("№")}</th><th>{sl("Дейност")}</th><th>{sl("Готово")}</th><th>{sl("Дата")}</th><th>{sl("Резултат / бележка")}</th></tr></thead>
     <tbody>
      {(tasks.length?tasks.map(t=>t.label):["","",""]).map((label,i)=>
       <tr key={i}>
        <td>{i+1}</td><td>{label?<PreviewText value={label}/>:"________________"}</td>
        <td><span className={ui.box}/></td>
        <td>__.__.____</td><td className={ui.writeLine}></td>
       </tr>
      )}
     </tbody>
    </table>
   </section>
   <section>
    <h2>{sl("Допълнителни констатации")}</h2>
    <div className={ui.lines}></div>
    <div className={ui.lines}></div>
   </section>
   <section className={ui.signatures}>
    <p>{sl("Техник")} __________________________</p>
    <p>{sl("Дата")} ______________ {sl("Подпис")} ______________</p>
    <p>{sl("Приел")} __________________________</p>
   </section>
  </article></DocumentTextPreview>
 </main>;
}