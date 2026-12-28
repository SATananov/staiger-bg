import {requireServiceAccess} from "@/app/admin/staff/service-access-check";
import Link from "next/link";
import Image from "next/image";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {SERVICE_PATH,UUID,numberLabel,displayDate,categories,type Order} from "../../../model";
import {PrintButton} from "../../../print-button";
import ui from "./history-print.module.css";

export default async function HistoryPrint({params}:{params:Promise<{listingId:string}>}){
 const {listingId}=await params;
 if(!UUID.test(listingId))notFound();
 const staff=await requireStaffPage("customers:manage");
 await requireServiceAccess(staff,"orders");
 const {data,error}=await staff.client.rpc("admin_service_machine_history",{p_listing_id:listingId});
 if(error)throw new Error("Сервизната история не е достъпна.");
 const rows=(Array.isArray(data)?data:[]) as Order[];
 return <main className={ui.page}>
  <div className={ui.tools}><Link href={SERVICE_PATH+"/machine-history/"+listingId}>← Към историята</Link><PrintButton/></div>
  <article className={ui.paper}>
   <header className={ui.header}>
    <Image src="/images/brand/logo-master.svg" alt="STAIGER BG" width={140} height={50}/>
    <div><h1>Сервизна история на машина</h1><p>STAIGER BG · Архив на приключените обслужвания</p></div>
   </header>
   <section><h2>Машина</h2>
    <p>{rows[0]?rows[0].machine_name+" · "+rows[0].machine_code:"Каталожен идентификатор · "+listingId}</p>
    <p>Издадено на {new Intl.DateTimeFormat("bg-BG",{timeZone:"Europe/Sofia",dateStyle:"long"}).format(new Date())}</p>
   </section>
   {!rows.length&&<section><p>Няма приключени обслужвания.</p></section>}
   {rows.map(o=><section className={ui.entry} key={o.id}>
    <h2>{numberLabel(o.number)} · {categories[o.details.category as keyof typeof categories]||"Обслужване"}</h2>
    <p><strong>Приключено</strong> · {displayDate(o.details.actual_end)}</p>
    {([["Заявка",o.details.symptoms],["Диагноза",o.details.diagnosis],["Извършена работа",o.details.work],["Части и консумативи",o.details.parts],["Бележки",o.details.notes]]).map(([label,value])=>
     value?<p className={ui.notes} key={label}><strong>{label}</strong> · {value}</p>:null)}
    {!!o.checklist?.length&&<table><thead><tr><th>Дейност</th><th>Изпълнител</th><th>Дата</th><th>Резултат</th></tr></thead>
     <tbody>{o.checklist.map((c,i)=><tr key={i}><td>{c.label}</td><td>{c.technician_name||"—"}</td><td>{c.date?c.date.split("-").reverse().join("."):"—"}</td><td>{c.note||"—"}</td></tr>)}</tbody></table>}
    {!!o.technicians?.length&&<p><strong>Екип</strong> · {o.technicians.map(t=>t.name).join(", ")}</p>}
   </section>)}
   <footer>STAIGER BG · Сервизна документация</footer>
  </article>
 </main>;
}