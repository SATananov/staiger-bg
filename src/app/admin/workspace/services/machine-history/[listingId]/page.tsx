import {requireServiceAccess} from "@/app/admin/staff/service-access-check";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {SERVICE_PATH,UUID,numberLabel,displayDate,type Order} from "../../model";
import ui from "../../service.module.css";

export default async function MachineHistory({params}:{params:Promise<{listingId:string}>}){
 const {listingId}=await params;
 if(!UUID.test(listingId))notFound();
 const staff=await requireStaffPage("customers:manage");
 await requireServiceAccess(staff,"orders");
 const {data,error}=await staff.client.rpc("admin_service_machine_history",{
  p_listing_id:listingId
 });
 const rows=(Array.isArray(data)?data:[]) as Order[];

 return <AdminFrame signedIn staff={staff}><main className={ui.page}>
  <header className={ui.header}>
   <div><h1>Сервизна история</h1>
   <p>{rows[0]?rows[0].machine_name+" · "+rows[0].machine_code:"Архив на обслужванията"}</p></div>
   <div className={ui.actions}><Link className={ui.primary} href={SERVICE_PATH+"/machine-history/"+listingId+"/print"} target="_blank">История / PDF</Link><Link className={ui.secondary} href={SERVICE_PATH}>← Към сервиза</Link></div>
  </header>
  {error?<Feedback>Историята не е достъпна. Проверете SQL миграцията и правата.</Feedback>:
   !rows.length?<section className={ui.card}><h2>Няма приключени обслужвания</h2>
    <p>Приключените поръчки за тази машина ще се появят тук.</p></section>:
   rows.map(o=><article key={o.id} className={ui.card}>
    <div className={ui.heading}>
     <div><h2>{numberLabel(o.number)}</h2>
      <p>Дата на изпълнение · {displayDate(o.details.actual_end)}</p></div>
     <span className={ui.badge+" "+ui.done}>Приключена</span>
    </div>
    <p><strong>Извършена работа</strong></p>
    <p className={ui.text}>{o.details.work||"—"}</p>
    {!!o.checklist?.length&&<details>
     <summary>Проверки и резултати</summary>
     <ul>{o.checklist.map((c,i)=><li key={i}>
      {c.label}{c.technician_name&&" · "+c.technician_name} · {c.done?"Изпълнено":"Без отметка"} · {c.date||"—"}
      {c.note&&" · "+c.note}
     </li>)}</ul>
    </details>}
    <details>
     <summary>Диагноза, части и екип</summary>
     <p><strong>Диагноза</strong> · {o.details.diagnosis||"—"}</p>
     <p><strong>Части и консумативи</strong> · {o.details.parts||"—"}</p>
     <p><strong>Бележки</strong> · {o.details.notes||"—"}</p>
     <p><strong>Екип</strong> · {(o.technicians??[]).map(t=>t.name).join(", ")||"—"}</p>
    </details>
    <div className={ui.actions}>
     <Link className={ui.secondary} href={SERVICE_PATH+"/"+o.id}>Отвори поръчката</Link>
     <Link className={ui.primary} href={SERVICE_PATH+"/"+o.id+"/print"} target="_blank">Сервизен отчет / PDF</Link>
    </div>
   </article>)}
 </main></AdminFrame>;
}