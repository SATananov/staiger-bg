import {requireServiceAccess} from "@/app/admin/staff/service-access-check";
import Link from "next/link";
import Image from "next/image";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {SERVICE_PATH,UUID,modes,states,categories,numberLabel,displayDate,type Order} from "../../model";
import {shiftLabel} from "@/app/admin/workspace/client-quotes/document-shifts";
import {PrintButton} from "../../print-button";
import ui from "../../service.module.css";
export default async function PrintService({params}:{params:Promise<{orderId:string}>}){
 const {orderId}=await params;
 if(!UUID.test(orderId))notFound();
 const staff=await requireStaffPage("customers:manage");
 await requireServiceAccess(staff,"orders");
 const {data,error}=await staff.client.rpc("admin_service_workspace",{p_action:"read",p_id:orderId,p_version:null,p_data:{}});
 if(error||!data?.id)notFound();
 const o=data as Order,d=o.details;
 const fields=[["Заявка",d.symptoms],["Диагноза",d.diagnosis],["Извършена работа",d.work],["Части и консумативи",d.parts],["Бележки",d.notes]];
 return <main className={ui.printPage}><div className={ui.tools+" "+ui.heading}>
  <Link href={SERVICE_PATH+"/"+o.id}>← Назад</Link><PrintButton/></div>
  <article className={ui.paper}><header className={ui.heading}><Image src="/images/brand/logo-master.svg" alt="STAIGER BG" width={125} height={44}/><div><h1>Сервизен отчет</h1>{numberLabel(o.number)} · {states[o.state]}</div></header>
   <section><h2>Основни данни</h2><p>{o.ownership==="internal"?"Собственост":"Клиент"} · {o.customer_name}</p><p>Машина · {o.machine_name} · {o.machine_code}</p><p>{modes[o.mode]} · {categories[d.category as keyof typeof categories]}</p>
    {d.location&&<p>Обект · {d.location}</p>}{d.contact&&<p>Контакт · {d.contact}</p>}</section>
   <section><h2>Период</h2><p>Планиран · {displayDate(d.planned_start)} — {displayDate(d.planned_end)}</p><p>Реален · {displayDate(d.actual_start)} — {displayDate(d.actual_end)}</p></section>
   {fields.map(([label,value])=>value?<section key={label}><h2>{label}</h2><p className={ui.text}>{value}</p></section>:null)}
   {!!o.checklist?.length&&<section><h2>Сервизен чек</h2>
    <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}><thead><tr>{["Дейност","Изпълнено","Дата","Резултат / бележка"].map(v=><th key={v} style={{textAlign:"left",borderBottom:"1px solid #777",padding:6}}>{v}</th>)}</tr></thead>
    <tbody>{o.checklist.map((c,i)=><tr key={i}><td style={{padding:6,borderBottom:"1px solid #ccc"}}>{c.label}{c.technician_name&&<div>Изпълнител · {c.technician_name}</div>}</td>
     <td style={{padding:6,borderBottom:"1px solid #ccc"}}>{c.done?"☑":"☐"}</td>
     <td style={{padding:6,borderBottom:"1px solid #ccc"}}>{c.date?c.date.split("-").reverse().join("."):"________"}</td>
     <td style={{padding:6,borderBottom:"1px solid #ccc"}}>{c.note||"________"}</td></tr>)}</tbody></table>
   </section>}
   {!!o.technicians?.length&&<section><h2>Екип</h2>{o.technicians.map(t=><p key={t.id}>{t.role==="lead"?"Водещ техник":"Техник"} · {t.name} · {t.title} · {shiftLabel(t.shift,"bg")} {t.start&&displayDate(t.start)+" — "+displayDate(t.end)} {t.note}</p>)}</section>}
   <section><p>Изпълнил ____________________ &nbsp; Приел ____________________</p></section>
  </article></main>;
}
