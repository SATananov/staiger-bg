import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import {requireServiceAccess} from "@/app/admin/staff/service-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {SERVICE_PATH,modes,states,numberLabel,displayDate,categories,type Order,type Mode,type State} from "./model";
import ui from "./service.module.css";

type Query={view?:string;state?:string;q?:string;day?:string;offset?:string};
export default async function Services({searchParams}:{searchParams:Promise<Query>}){
 const staff=await requireStaffPage("customers:manage");
 const access=await requireServiceAccess(staff,"orders");
 const p=await searchParams;
 const view=p.view==="mobile"||p.view==="workshop"||p.view==="schedule"?p.view:"all";
 const state=p.state&&Object.hasOwn(states,p.state)?p.state:"all";
 const q=(p.q??"").trim().slice(0,100);
 const day=view==="schedule"?(/^\d{4}-\d{2}-\d{2}$/.test(p.day??"")?p.day!:new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Sofia"}).format(new Date())):"";
 const offset=Math.max(0,Math.min(100000,Math.floor(Number(p.offset)||0)));
 const {data,error}=await staff.client.rpc("admin_service_workspace",{p_action:"list",p_id:null,p_version:null,p_data:{mode:view==="mobile"||view==="workshop"?view:"all",state,q,day,offset}});
 const result=data as {rows?:Order[];more?:boolean}|null;
 const rows=Array.isArray(result?.rows)?result.rows:[];
 const href=(v:string,o=0)=>SERVICE_PATH+"?"+new URLSearchParams({view:v,state,q,...(v==="schedule"&&day?{day}:{}),...(o?{offset:String(o)}:{})});
 return <AdminFrame signedIn staff={staff}><main className={ui.page}>
  <header className={ui.header}><div><p className={ui.eyebrow}>Сервизна дейност</p><h1>Сервиз и профилактика</h1><p>Планирайте обслужвания, следете екипа и приключвайте отчетите.</p></div>
   <div className={ui.actions}><Link className={ui.secondary} href={SERVICE_PATH+"/requests"}>Клиентски заявки</Link>
   {access.orderManage&&<Link className={ui.primary} href={SERVICE_PATH+"/new"}>+ Ново обслужване</Link>}</div></header>
  <nav className={ui.tabs} aria-label="Изглед на сервиза">
   {([["all","Всички обслужвания"],["workshop","Стационарен"],["mobile","Мобилен"],["schedule","График"]] as const).map(([v,label])=><Link key={v} href={href(v)} aria-current={view===v?"page":undefined}>{label}</Link>)}
  </nav>
  <section className={ui.guide} aria-label="Работа със сервизни поръчки">
   <strong>Как да работите със сервиза</strong>
   <span>Създайте обслужване за машина, планирайте екипа и отбележете извършените проверки в досието.</span>
  </section>
  <form method="get" className={ui.card+" "+ui.toolbar}>
   <input type="hidden" name="view" value={view}/>
   <label className={ui.field}>Търсене<input type="search" name="q" defaultValue={q} placeholder="Обслужване, клиент или машина" maxLength={100}/></label>
   <label className={ui.field}>Статус<select name="state" defaultValue={state}><option value="all">Всички</option>
    {Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   {view==="schedule"&&<label className={ui.field}>Дата<BulgarianDateInput name="day" defaultValue={day} required/></label>}
   <button type="submit" className={ui.primary}>Приложи филтрите</button>
   <Link className={ui.secondary} href={SERVICE_PATH+(view==="all"?"":"?view="+view)}>Изчисти</Link>
  </form>
  {error?<Feedback>Сервизните поръчки не са достъпни. Проверете миграцията и правата.</Feedback>:
   <section className={ui.rows} aria-label="Сервизни поръчки">
    {!rows.length&&<div className={ui.card+" "+ui.emptyState}>
  <h2>{view==="schedule"?"Няма планирани обслужвания за деня":"Няма намерени сервизни обслужвания"}</h2>
  <p className={ui.muted}>Създайте сервизна поръчка или променете филтрите.</p>
  <div className={ui.actions}>
    {access.orderManage&&<Link className={ui.primary} href={SERVICE_PATH+"/new"}>+ Ново обслужване</Link>}
    <Link className={ui.secondary} href={SERVICE_PATH+"?view="+view}>Изчисти филтрите</Link>
  </div>
</div>}
    {rows.map(o=><article className={ui.card+" "+ui.row} key={o.id}>
     <div><small>{o.customer_name}</small><Link className={ui.number} href={SERVICE_PATH+"/"+o.id}>{numberLabel(o.number)}</Link>
      <strong>{o.machine_name}</strong><small>{o.machine_code || "Без каталожен код"}</small></div>
     <div><small>Обслужване</small><strong>{categories[o.details?.category as keyof typeof categories]??"Не е посочено"}</strong><small>{modes[o.mode as Mode]}</small></div>
     <div><small>Планиран период</small><strong>{o.details?.planned_start?displayDate(o.details.planned_start):"Не е планирано"}</strong>{o.details?.planned_end&&<small>До {displayDate(o.details.planned_end)}</small>}</div>
     <span className={ui.badge+" "+(o.state==="completed"?ui.done:o.state==="cancelled"?ui.cancel:ui.active)}>{states[o.state as State]}</span>
     <div className={ui.actions}><Link className={ui.primary} href={SERVICE_PATH+"/"+o.id}>Отвори досието</Link>
      <Link className={ui.secondary} href={SERVICE_PATH+"/"+o.id+"/print"} target="_blank">Отчет PDF</Link></div>
    </article>)}
    {(offset>0||result?.more)&&<nav className={ui.pagination}>
     {offset>0?<Link className={ui.secondary} href={href(view,Math.max(0,offset-50))}>← Предишни</Link>:<span/>}
     {result?.more&&<Link className={ui.secondary} href={href(view,offset+50)}>Следващи →</Link>}</nav>}
   </section>}
 </main></AdminFrame>;
}
