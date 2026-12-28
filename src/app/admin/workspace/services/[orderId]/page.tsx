import {requireServiceAccess} from "@/app/admin/staff/service-access-check";
import {ServiceLocation} from "../service-location";
import Link from "next/link";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {SERVICE_PATH,UUID,modes,states,categories,numberLabel,type Order,type Person} from "../model";
import {serviceAction} from "../actions";
import {Technicians} from "../technicians";
import ui from "../service.module.css";
import {AssignedServiceChecklist} from "../assigned-service-checklist";
import {ServiceRequestReply,type ReplyContext} from "../request-reply";
import layout from "../order-layout.module.css";

const eventNames:Record<string,string>={create:"Създадена",save:"Запазена",plan:"Планирана",start:"Започната",complete:"Приключена",cancel:"Отказана"};
export default async function ServiceDetail({params,searchParams}:{params:Promise<{orderId:string}>;searchParams:Promise<{error?:string;saved?:string;reply?:string}>}){
 const {orderId}=await params;
 if(!UUID.test(orderId))notFound();
 const staff=await requireStaffPage("customers:manage");
 const access=await requireServiceAccess(staff,"orders");
 const [query,result,directory,requestDate,reply]=await Promise.all([searchParams,
  staff.client.rpc("admin_service_workspace",{p_action:"read",p_id:orderId,p_version:null,p_data:{}}),
  staff.client.rpc("admin_document_staff_directory"),
  staff.client.rpc("admin_service_request_date",{p_order_id:orderId}),
  staff.client.rpc("admin_service_request_reply",{p_action:"read",p_order_id:orderId,p_data:{}})]);
 if(result.error?.code==="P0002")notFound();
 const o=result.data as Order|null;
 if(result.error||!o?.id)return <AdminFrame signedIn staff={staff}><Feedback>Сервизното обслужване не е достъпно. Проверете миграцията и правата.</Feedback></AdminFrame>;
 const locked=o.state==="completed"||o.state==="cancelled",d=o.details;
 const desired=typeof requestDate.data==="string"?/^(\d{4})-(\d{2})-(\d{2})$/.exec(requestDate.data):null;
 const desiredLabel=desired?desired[3]+"."+desired[2]+"."+desired[1]:"";
 const people=(Array.isArray(directory.data)?directory.data:[]) as Person[];
 const hidden=(action:string)=><><input type="hidden" name="action" value={action}/><input type="hidden" name="id" value={o.id}/><input type="hidden" name="version" value={o.version}/></>;
 const textField=(key:"symptoms"|"diagnosis"|"work"|"parts"|"notes",label:string,required=false)=><label className={ui.field+" "+ui.full}>{label}<textarea name={key} defaultValue={d[key]} required={required} maxLength={8000} disabled={locked}/></label>;
 const input=(key:"location"|"contact"|"planned_start"|"planned_end"|"actual_start"|"actual_end",label:string,date=false)=><label className={ui.field}>{label}<input name={key} type={date?"datetime-local":"text"} defaultValue={d[key]} disabled={locked} maxLength={date?16:500}/></label>;
 const transitions=o.state==="draft"?[["plan","Планирай"],["cancel","Откажи"]]:o.state==="planned"?[["start","Започни работа"],["cancel","Откажи"]]:o.state==="in_progress"?[["complete","Приключи обслужването"]]:[];
 return <AdminFrame signedIn staff={staff}><div className={ui.page+" "+layout.page}>
  <Link className={layout.back} href={SERVICE_PATH}>← Към сервиза</Link>
  <header className={ui.header}><div><p className={ui.eyebrow}>Сервизно досие</p><h1>{numberLabel(o.number)}</h1><p>{o.machine_name} · {o.machine_code||"Без код"} · {modes[o.mode]}</p></div>
   <div className={ui.actions}>
    {access.reply&&reply.data&&<Link className={ui.primary} href={SERVICE_PATH+"/"+o.id+"?reply=compose#client-reply"}>Отговор до клиента</Link>}
    <span className={ui.badge+" "+(o.state==="completed"?ui.done:ui.active)}>{states[o.state]}</span>
    <Link className={ui.primary} href={SERVICE_PATH+"/"+o.id+"/work-sheet"} target="_blank">
  Работен лист за екипа
</Link>

    <Link className={ui.secondary} href={SERVICE_PATH+"/"+o.id+"/print"} target="_blank">Отчет PDF</Link>
    {o.listing_id&&<Link className={ui.secondary}
 href={SERVICE_PATH+"/machine-history/"+o.listing_id}>
 Сервизна история
</Link>}</div></header>
  {query.saved&&<Feedback ok>Промяната е запазена.</Feedback>}
  {query.error&&<Feedback>{query.error==="conflict"?"Обслужването е променено от друг служител. Обновете страницата.":query.error==="locked"?"Действието е блокирано. Проверете отчета, датите и отметките в сервизния чек, както и дали е избран тестов служител.":"Проверете периода, екипа и задължителните полета. Запазете данните преди промяна на статуса."}</Feedback>}
  <section className={ui.card+" "+layout.overview}><dl className={ui.facts+" "+layout.facts}><div><dt>{o.ownership==="internal"?"Собственост":"Клиент"}</dt><dd>{o.customer_name}</dd></div><div><dt>Машина</dt><dd>{o.machine_name}</dd></div><div><dt>Номер</dt><dd>{o.machine_code||"—"}</dd></div>
   {desiredLabel&&<div><dt>Желана дата от клиента</dt><dd>{desiredLabel}</dd></div>}
  </dl>

  {requestDate.error&&<Feedback>Желаната дата от заявката временно не е достъпна. Проверете миграцията за сервизни заявки.</Feedback>}
  </section>
  {query.reply==="saved"&&<Feedback ok>Черновата на отговора е запазена.</Feedback>}
  {query.reply==="error"&&<Feedback>Отговорът не е запазен. Проверете датата и текста.</Feedback>}
  {reply.error&&<Feedback>Формата за отговор временно не е достъпна. Проверете миграцията.</Feedback>}
  {access.reply&&reply.data&&<ServiceRequestReply orderId={o.id} number={numberLabel(o.number)}
   context={reply.data as ReplyContext} open={!!query.reply}/>}
  <section className={ui.guide}>
   <strong>{o.state==="draft"?"Следващо действие · Планиране":o.state==="planned"?"Следващо действие · Започване":o.state==="in_progress"?"Следващо действие · Отчет":"Обслужването е затворено"}</strong>
   <span>{o.state==="draft"?"Проверете периода и дейностите, след което планирайте обслужването.":o.state==="planned"?"Проверете екипа и започнете работата, когато машината е приета.":o.state==="in_progress"?"Отбележете проверките и запазете отчета преди приключване.":"Данните са само за преглед. Отчетът и историята остават достъпни."}</span>
  </section>
  {access.orderManage&&<form action={serviceAction} className={ui.stack}>
   {hidden("save")}
   <details className={ui.card} open={!reply.data&&o.state!=="in_progress"}><summary>1. Заявка и организация</summary><div className={ui.grid}>
    <label className={ui.field}>Вид обслужване<select name="category" defaultValue={d.category} disabled={locked}>{Object.entries(categories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <ServiceLocation mobile={o.mode==="mobile"} initial={d.location||""}/>{input("contact","Контакт на обекта")}
    {textField("symptoms","Описание на обслужването",true)}
    {input("planned_start","Планирано начало",true)}{input("planned_end","Планиран край",true)}
   </div></details>
   {directory.error&&<Feedback>Списъкът със служители не е достъпен.</Feedback>}
   <details className={ui.card}><summary>2. Сервизен екип</summary><Technicians people={people} initial={o.technicians??[]} plannedStart={d.planned_start} plannedEnd={d.planned_end} locked={locked}/></details>
   <details className={ui.card} open={o.state==="in_progress"}><summary>3. Проверки и дейности</summary><AssignedServiceChecklist initial={o.checklist??[]} people={people.filter(p=>o.technicians.some(t=>t.id===p.id))} locked={locked}/></details>
   <details className={ui.card} ><summary>4. Извършена работа и отчет</summary><div className={ui.grid}>
    {input("actual_start","Реално начало",true)}{input("actual_end","Реален край",true)}
    {textField("diagnosis","Констатации / диагноза")}{textField("work","Извършена работа")}
    {textField("parts","Части и консумативи")}{textField("notes","Бележки")}
   </div></details>
   {!locked&&<div className={ui.actions}><button className={ui.primary}>Запази данните</button></div>}
  </form>}
  {!!transitions.length&&<section className={ui.card}><h2>Следващо действие</h2><p>Запазете промените по-горе преди смяна на статуса. Приключването заключва отчета.</p><div className={ui.actions}>
   {transitions.filter(([action])=>(action==="complete"?access.complete:access.orderManage)&&!(action==="cancel"&&o.return_reservation_id)).map(([action,label])=><form action={serviceAction} key={action}>{hidden(action)}{action==="complete"&&o.ownership==="internal"&&<label><input type="checkbox" name="ready" value="true" required/> Потвърждавам техническата готовност</label>}<button className={action==="cancel"?ui.danger:ui.primary}>{label}</button></form>)}</div></section>}
  <details className={ui.card}><summary>История на обслужването</summary>{(o.events??[]).map((e,i)=><p key={i}>{eventNames[e.action]??e.action} · {new Intl.DateTimeFormat("bg-BG",{timeZone:"Europe/Sofia",dateStyle:"short",timeStyle:"short"}).format(new Date(e.at))}</p>)}</details>
 </div></AdminFrame>;
}
