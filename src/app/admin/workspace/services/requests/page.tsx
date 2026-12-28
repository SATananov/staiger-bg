import {requireServiceAccess} from "@/app/admin/staff/service-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {requestKindLabels,requestNumber,type RequestKind,type RequestPayload} from "@/lib/service-requests/model";
import {SERVICE_PATH,UUID} from "../model";
import ui from "../service.module.css";
import layout from "./request-layout.module.css";
import {handleServiceRequest} from "./actions";

type Row={id:string;number:number;status:"new"|"converted"|"rejected";created_at:string;kind:RequestKind;name:string;model:string};
type Detail={id:string;number:number;status:Row["status"];created_at:string;payload:RequestPayload;service_order_id:string|null;rejection_reason:string|null};
const path=SERVICE_PATH+"/requests";
const statusLabels={new:"За обработка",converted:"Създадено обслужване",rejected:"Отказана"};
const owners={sold:"Закупена от STAIGER BG",rented:"Наета от STAIGER BG",personal:"Лична / друга машина"};
const date=(v:string)=>new Intl.DateTimeFormat("bg-BG",{timeZone:"Europe/Sofia",dateStyle:"short",timeStyle:"short"}).format(new Date(v));
export default async function Requests({searchParams}:{searchParams:Promise<{id?:string;status?:string;offset?:string;customer?:string;machine?:string;customerId?:string;error?:string}>}){
 const staff=await requireStaffPage("customers:manage"),p=await searchParams;
 const access=await requireServiceAccess(staff,"requests");
 const status=p.status==="all"||p.status==="converted"||p.status==="rejected"?p.status:"new";
 const offset=Math.max(0,Math.min(100000,Math.floor(Number(p.offset)||0)));
 const id=p.id&&UUID.test(p.id)?p.id:"";
 const [list,detail]=await Promise.all([
  staff.client.rpc("admin_service_requests",{p_action:"list",p_id:null,p_data:{status,offset}}),
  id?staff.client.rpc("admin_service_requests",{p_action:"read",p_id:id,p_data:{}}):Promise.resolve({data:null,error:null})
 ]);
 const rows=(Array.isArray(list.data)?list.data:[]) as Row[],r=detail.data as Detail|null;
 const customerQuery=(p.customer??r?.payload.name??"").trim().slice(0,100),machineQuery=(p.machine??"").trim().slice(0,100);
 const [customers,listings]=r?.status==="new"?await Promise.all([
  staff.client.rpc("admin_v40_customer_list_names",{p_query:customerQuery,p_kind:"all",p_status:"active",p_country:"all",p_assignee:"all",p_relationship:"all",p_offset:0,p_limit:51}),
  staff.client.rpc("admin_service_request_machines",{p_id:r.id,p_query:machineQuery})
 ]):[{data:[],error:null},{data:[],error:null}];
 const cs=(Array.isArray(customers.data)?customers.data:[]) as {id:string;name:string;number:number|string}[];
 const chosen=p.customerId&&UUID.test(p.customerId)&&r?.status==="new"
  ?await staff.client.rpc("admin_v40_customer_detail",{p_id:p.customerId}):null;
 const selected=chosen?.data as {id:string;name:string;number:number|string;archived?:boolean}|null|undefined;
 if(selected?.id&&!selected.archived&&!cs.some(c=>c.id===selected.id))cs.unshift(selected);
 const matches=cs.filter(c=>c.name.trim().toLocaleLowerCase("bg")===r?.payload.name.trim().toLocaleLowerCase("bg"));
 const suggested=selected?.id&&!selected.archived?selected.id:matches.length===1?matches[0].id:"";
 const ls=(Array.isArray(listings.data)?listings.data:[]) as {id:string;listing_code:string;model:string;kind:string}[];
 return <AdminFrame signedIn staff={staff}><div className={ui.page+" "+layout.page}>
  <header className={ui.header}><div><h1>Клиентски сервизни заявки</h1><p>Прегледайте входящите заявки и ги свържете с клиент и машина.</p></div>
   <Link className={ui.secondary} href={SERVICE_PATH}>← Към сервиза</Link></header>
  {p.error&&<Feedback>Проверете избраните данни. Възможно е заявката вече да е обработена.</Feedback>}
  {list.error&&<Feedback>Заявките временно не са достъпни.</Feedback>}
  {id&&(detail.error||!r)&&<Feedback>Заявката не е достъпна.</Feedback>}
  {r&&<section className={ui.card}>
   <h2>{requestNumber(r.number)} · {statusLabels[r.status]}</h2><p>{date(r.created_at)}</p>
   <dl className={ui.facts+" "+layout.facts}>
    <div><dt>Клиент</dt><dd>{r.payload.name}</dd></div>
    <div><dt>Контакт</dt><dd>{[r.payload.phone,r.payload.email].filter(Boolean).join(" · ")}</dd></div>
    <div><dt>Вид</dt><dd>{requestKindLabels[r.payload.kind]}</dd></div>
    <div><dt>Машина</dt><dd>{r.payload.model} · {r.payload.code||"Без код"}</dd></div>
    <div><dt>Произход</dt><dd>{owners[r.payload.ownership]}</dd></div>
    <div><dt>Място</dt><dd>{r.payload.mode==="mobile"?"Мобилен сервиз":"Сервизна база"} · {[r.payload.city,r.payload.address].filter(Boolean).join(", ")}</dd></div>
    <div><dt>Желана дата</dt><dd>{r.payload.date||"—"}</dd></div>
   </dl>
   <h3>Описание</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{r.payload.description}</p>
   {r.rejection_reason&&<p>Причина · {r.rejection_reason}</p>}
   {r.service_order_id&&<Link className={ui.primary} href={SERVICE_PATH+"/"+r.service_order_id}>Отвори обслужването</Link>}
   {r.status==="new"&&access.requestManage&&<>
    {access.orderManage&&<><h3>Създай обслужване</h3>
    <p>Използвайте данните от заявката за еднократно обслужване или свържете съществуващ клиент.</p>
    <p><Link className={ui.secondary} href={"/admin/workspace/customers/new?serviceRequest="+r.id}>Създай клиентско досие от заявката</Link></p>
    <form method="get" className={ui.toolbar}>
     <input type="hidden" name="id" value={r.id}/>
     <label className={ui.field}>Търси клиент<input name="customer" defaultValue={customerQuery}/></label>
     <label className={ui.field}>Модел / каталожен код<input name="machine" placeholder="Търсене в каталога" defaultValue={machineQuery}/></label>
     <button className={ui.secondary}>Търси</button>
    </form>
    {(customers.error||listings.error)&&<Feedback>Каталозите не са достъпни.</Feedback>}
    <form action={handleServiceRequest} className={ui.stack}>
     <input type="hidden" name="id" value={r.id}/><input type="hidden" name="action" value="convert"/>
     <label className={ui.field}>Клиентско досие<select name="customer_id" key={suggested} defaultValue={suggested}><option value="">Без досие · Еднократно обслужване</option>{cs.map(c=><option key={c.id} value={c.id}>{c.name} · КЛ-{String(c.number).padStart(6,"0")}</option>)}</select></label>
     <label className={ui.field}>Конкретна машина от STAIGER BG<select name="listing_id" key={machineQuery} defaultValue=""><option value="">Без връзка · {r.payload.model}</option>{ls.map(l=><option key={l.id} value={l.id}>{l.model} · {l.listing_code} · {l.kind==="rental"?"Наем":"Продажба"}</option>)}</select></label>
     <p>{ls.length?("Показани машини: "+ls.length+". Потвърдете конкретния каталожен код."): "Няма съвпадения. Можете да потърсите по код или да използвате данните от заявката."}</p>
     <label className={ui.field}>Сериен или инвентарен номер за външна машина<input name="machine_code" defaultValue={r.payload.code} maxLength={100}/></label>
     <button className={ui.primary}>Създай сервизно обслужване</button>
    </form>
    </>}<details><summary>Откажи заявката</summary>
     <form action={handleServiceRequest} className={ui.stack}>
      <input type="hidden" name="id" value={r.id}/><input type="hidden" name="action" value="reject"/>
      <label className={ui.field}>Причина *<textarea name="reason" required maxLength={1000}/></label>
      <button className={ui.danger}>Потвърди отказа</button>
     </form>
    </details>
   </>}
  </section>}
  <nav className={ui.tabs}>{([["new","За обработка"],["converted","Обработени"],["rejected","Отказани"],["all","Всички"]] as const).map(([v,label])=><Link key={v} href={path+"?status="+v} aria-current={v===status?"page":undefined}>{label}</Link>)}</nav>
  <section className={ui.rows}>{!rows.length&&<p className={ui.card}>Няма заявки в този изглед.</p>}
   {rows.map(x=><article className={ui.card+" "+ui.row} key={x.id}>
    <div><strong>{requestNumber(x.number)}</strong><small>{x.name} · {x.model}</small></div>
    <div>{requestKindLabels[x.kind]} · {statusLabels[x.status]}</div><small>{date(x.created_at)}</small>
    <Link className={ui.primary} href={path+"?id="+x.id+"&status="+status}>Преглед</Link>
   </article>)}
  </section>
  <nav className={ui.pagination}>
   {offset>0&&<Link href={path+"?status="+status+"&offset="+Math.max(0,offset-50)}>← Предишни</Link>}
   {rows.length===50&&<Link href={path+"?status="+status+"&offset="+(offset+50)}>Следващи →</Link>}
  </nav>
 </div></AdminFrame>;
}
