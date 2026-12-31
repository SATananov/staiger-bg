import {requireRentalAccess} from "@/app/admin/staff/rental-access-check";
import {RequestRowWindows} from "./request-row-windows";
import {RequestPreview} from "./request-preview";
import Image from "next/image";
import {readOfferPreviews} from "../machines/offer-visual";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {listingUuid,rentalReference,type RentalRequest} from "@/lib/rental-requests/model";
import {RentalReply,type RentalReplyDraft} from "./reply";
import {asReplyLanguage,replyLanguageNames} from "@/lib/customer-reply-language";
import {handleRentalRequest} from "./actions";
import ui from "./requests.module.css";
type Row={id:string;number:number;status:"new"|"quoted"|"rejected";created_at:string;listing_id:string;listing_code:string;model:string;payload:RentalRequest;quote_id:string|null;rejection_reason:string|null};
const labels={new:"За обработка",quoted:"Създадена оферта",rejected:"Отказано"};
const path="/admin/workspace/rental-requests";
const countryName=(v:string|undefined)=>v&&["BG","GR","RS"].includes(v)?new Intl.DisplayNames(["bg"],{type:"region"}).of(v)||v:v||"";
const day=(v:string)=>{const a=v?.split("-");return a?.length===3?a[2]+"."+a[1]+"."+a[0]:v||"—";};
export default async function RentalRequests({searchParams}:{searchParams:Promise<{reply?:string;id?:string;status?:string;customer?:string;customerId?:string;offset?:string;error?:string;saved?:string}>}){
 const staff=await requireStaffPage("customers:manage"),p=await searchParams;
 const rentalAccess=await requireRentalAccess(staff);
 const status=p.status==="all"||p.status==="quoted"||p.status==="rejected"?p.status:"new";
 const offset=Math.max(0,Math.min(100000,Math.floor(Number(p.offset)||0)));
 const id=listingUuid.test(p.id??"")?p.id!:"";
 const [list,detail]=await Promise.all([
  staff.client.rpc("admin_rental_requests",{p_action:"list",p_id:null,p_data:{status,offset}}),
  id?staff.client.rpc("admin_rental_requests",{p_action:"read",p_id:id,p_data:{}}):Promise.resolve({data:null,error:null})
 ]);
 const rows=(Array.isArray(list.data)?list.data:[]) as Row[],r=detail.data as Row|null;
 const reply=r?await staff.client.rpc("admin_rental_request_reply",{p_action:"read",p_id:r.id,p_data:{}}):null;
 const draft=(reply?.data??null) as RentalReplyDraft|null;
 const query=(p.customer??r?.payload.name??"").trim().slice(0,100);
 const customers=rentalAccess.manage&&r?.status==="new"?await staff.client.rpc("admin_v40_customer_list_names",{p_query:query,p_kind:"all",p_status:"active",p_country:"all",p_assignee:"all",p_relationship:"all",p_offset:0,p_limit:51}):null;
 const options=(Array.isArray(customers?.data)?customers.data:[]) as {id:string;name:string;number:number|string}[];
 const chosen=listingUuid.test(p.customerId??"")?p.customerId!:"";
 const selected=chosen&&!options.some(c=>c.id===chosen)?await staff.client.rpc("admin_v40_customer_detail",{p_id:chosen}):null;
 const selectedRow=selected?.data as {id:string;name:string;number:number|string;archived?:boolean}|null|undefined;
 if(selectedRow?.id===chosen&&!selectedRow.archived)options.unshift(selectedRow);
 const exact=options.filter(c=>c.name.trim().toLocaleLowerCase()===r?.payload.name.trim().toLocaleLowerCase());
 const suggested=options.some(c=>c.id===chosen)?chosen:exact.length===1?exact[0].id:"";

 const listingIds=[...new Set([...rows.map(x=>x.listing_id),...(r?[r.listing_id]:[])])].filter(x=>listingUuid.test(x));
 const {data:listingData}=listingIds.length?await staff.client.from("listings").select("id,machine_id").in("id",listingIds):{data:[]};
 const machineByListing=new Map<string,string>((listingData??[]).map(x=>[x.id,x.machine_id as string] as const));
 const previews=await readOfferPreviews(staff.client,[...machineByListing.values()]);
 const thumb=(listingId:string)=>{const machine=machineByListing.get(listingId);const preview=machine?previews.get(machine):undefined;
  return preview&&machine?`/api/admin/media/${preview.id}/preview?machineId=${machine}&variant=thumbnail`:null;};
 const deliverySummary=await staff.client.rpc("admin_rental_reply_delivery",{p_action:"summary",p_id:null,p_data:{ids:rows.map(x=>x.id)}});
 const deliveryStates=(deliverySummary.data??{}) as Record<string,string>;
 const listHref=(s:string)=>path+"?status="+s;

 return <AdminFrame signedIn staff={staff}><main className={ui.page}>
  <header className={ui.header}><div><p className={ui.eyebrow}>Бизнес дейности / Наеми</p><h1>Запитвания за наем</h1>
   <p>Изберете заявка, проверете периода в календара и подгответе отговор или оферта.</p></div>
   <Link className={ui.secondary} href="/admin/workspace/availability">Наличност и календар</Link></header>
  {reply?.error&&<Feedback>Черновата на отговора временно не е достъпна. Проверете миграцията.</Feedback>}
  {(list.error||detail.error||customers?.error)&&<Feedback>Данните временно не са достъпни. Проверете миграцията и правата.</Feedback>}
  {p.error&&<Feedback>Действието не е изпълнено. Проверете избрания клиент и статуса.</Feedback>}
  {p.saved&&<Feedback ok>Промяната е запазена.</Feedback>}
  <nav className={ui.tabs} aria-label="Статус на запитванията">{(["new","quoted","rejected","all"] as const).map(s=>
   <Link key={s} aria-current={status===s?"page":undefined} href={listHref(s)}>{s==="all"?"Всички":labels[s]}</Link>)}</nav>
  {r&&<RequestPreview id={r.id} title={rentalReference(r.number)+" · "+r.payload.name} backUrl={listHref(status)} replyOnly={p.reply==="1"}><section className={ui.panel} aria-labelledby="request-detail">
   <div className={ui.detailHead}><div><p className={ui.eyebrow}>Избрано запитване</p>
    <h2 id="request-detail">{rentalReference(r.number)} · {r.payload.name}</h2></div>
    </div>
   <div className={ui.machine}><span className={ui.thumb}><Image src={thumb(r.listing_id)||"/images/brand/logo-master.svg"} width={84} height={58} unoptimized alt=""/></span>
    <div><strong>{r.model}</strong><small>{r.listing_code} · {labels[r.status]}</small></div></div>
   <dl className={ui.facts}>{[["Желан период",day(r.payload.start)+" – "+day(r.payload.end)],
    ["Контакт",[r.payload.phone,r.payload.email].filter(Boolean).join(" · ")],
    ["Място",[countryName(r.payload.country),r.payload.city,r.payload.address].filter(Boolean).join(", ")]].map(([k,v])=>
    <div key={k}><dt>{k}</dt><dd>{v||"—"}</dd></div>)}</dl>
   <div className={ui.actions} aria-label="Следващи действия">
    <Link className={ui.secondary} href={"/admin/workspace/availability?listing="+encodeURIComponent(r.listing_id)+"&date="+encodeURIComponent(r.payload.start)}>Провери наличността</Link>
    {r.quote_id&&<Link className={ui.primary} href={"/admin/workspace/client-quotes/"+r.quote_id}>Отвори офертата</Link>}
    {rentalAccess.reply&&r.status==="new"&&<RentalReply autoOpen={p.reply==="1"} id={r.id} listingId={r.listing_id} number={rentalReference(r.number)} name={r.payload.name} code={r.listing_code}
     requestedStart={r.payload.start} requestedEnd={r.payload.end} email={r.payload.email} phone={r.payload.phone}
     replyLanguage={asReplyLanguage(r.payload.locale)} draft={draft}/>}
   </div>
   <details className={ui.disclosure}><summary>Допълнителни данни</summary>
    <dl className={ui.facts}><div><dt>Език на отговор</dt><dd>{replyLanguageNames[asReplyLanguage(r.payload.locale)]}</dd></div>
     <div><dt>Услуги</dt><dd>{[r.payload.transport?"Транспорт":"",r.payload.operator?"Оператор":""].filter(Boolean).join(" · ")||"Без допълнителни услуги"}</dd></div></dl>
    {r.payload.notes&&<p className={ui.notes}>{r.payload.notes}</p>}
    {r.rejection_reason&&<p>Причина: {r.rejection_reason}</p>}
   </details>
   {rentalAccess.manage&&r.status==="new"&&<>
    <details className={ui.disclosure} open={!!p.customer||undefined}><summary>Подготви оферта</summary>
     <p>Изберете клиентско досие и език. Ще се създаде чернова на оферта. Резервацията се потвърждава отделно.</p>
     <form method="get" className={ui.form}><input type="hidden" name="id" value={r.id}/><input type="hidden" name="status" value={status}/>
      <label>Търси клиент<input name="customer" defaultValue={query}/></label><button className={ui.secondary}>Търси</button></form>
     <p><Link className={ui.secondary} href={"/admin/workspace/customers/new?rentalRequest="+r.id}>Създай клиентско досие</Link></p>
     <form action={handleRentalRequest} className={ui.form}><input type="hidden" name="id" value={r.id}/><input type="hidden" name="action" value="quote"/>
      <label>Клиентско досие<select name="customer_id" defaultValue={suggested} required><option value="">Изберете клиент</option>{options.map(c=><option key={c.id} value={c.id}>{c.name} · {c.number}</option>)}</select></label>
      <label>Език на офертата<select name="language" defaultValue={({bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as Record<string,string>)[r.payload.locale]||"bg-BG"}>
       <option value="bg-BG">Български</option><option value="en-GB">English</option><option value="el-GR">Ελληνικά</option><option value="sr-Latn-RS">Srpski</option></select></label>
      <button className={ui.primary}>Създай чернова на оферта</button></form>
    </details>
    <details className={ui.disclosure}><summary>Откажи запитването</summary>
     <form action={handleRentalRequest} className={ui.form}><input type="hidden" name="id" value={r.id}/><input type="hidden" name="action" value="reject"/>
      <label>Причина<input name="reason" maxLength={1000} required/></label><button className={ui.danger}>Потвърди отказа</button></form>
    </details>
   </>}
  </section></RequestPreview>}
  <section className={ui.panel}><h2>Списък със запитвания</h2><p className={ui.hint}>Отворете заявка, за да видите контакта, периода и действията.</p>
   {list.error?<p>Списъкът не е зареден.</p>:rows.length===0?<p>Няма запитвания по този филтър.</p>:
    <div className={ui.list}>{rows.map(x=><article className={ui.row} key={x.id}>
     <div className={ui.machine}><span className={ui.thumb}><Image src={thumb(x.listing_id)||"/images/brand/logo-master.svg"} width={84} height={58} unoptimized alt=""/></span>
      <div><strong>{x.model}</strong><small>{x.listing_code}</small></div></div>
     <div className={ui.info}><strong>{x.payload.name}</strong><small>{rentalReference(x.number)} · {day(x.payload.start)} – {day(x.payload.end)}</small></div>
     <span style={x.status==="new"&&deliveryStates[x.id]==="sent"?{background:"#e2f2eb",color:"#225940"}:x.status==="new"&&deliveryStates[x.id]==="draft"?{background:"#fff0cd",color:"#765012"}:undefined} className={ui.badge+" "+(x.status==="new"?ui.new:x.status==="rejected"?ui.rejected:ui.quoted)}>{x.status==="new"&&deliveryStates[x.id]==="sent"?"Изпратено":x.status==="new"&&deliveryStates[x.id]==="draft"?"Чернова":labels[x.status]}</span>
     <RequestRowWindows key={x.id} row={x} status={status} canReply={rentalAccess.reply} canManage={rentalAccess.manage}/>
    </article>)}</div>}
   <nav className={ui.pagination} aria-label="Страници">{offset>0&&<Link className={ui.secondary} href={listHref(status)+"&offset="+Math.max(0,offset-100)}>← Предишни</Link>}
    {rows.length===100&&<Link className={ui.secondary} href={listHref(status)+"&offset="+(offset+100)}>Следващи →</Link>}</nav>
  </section>
 </main></AdminFrame>;
}
