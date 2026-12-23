import Link from "next/link";
import {RentalRevision} from "./rental-revision";
import {readRentalMachinePhoto} from "./rental-machine-preview";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,adminStyles as styles} from "@/app/admin/admin-ui";
import {AdminText} from "@/lib/admin/admin-locale-context";
import {offerRevisionAction} from "./actions";
import {OfferText,OfferOption} from "../offer-text";

type Values={mode:string|null;amount:string|null;currency:string|null;unit:string|null;vat:string|null;status:string|null};
type Revision={kind:"rental"|"sale";code:string;machine_id:string;current_version:number;base_version:number;version:number;payload:Values;live:Values};
function parse(raw:unknown):Revision|null{
 if(!raw||typeof raw!=="object") return null;
 const r=raw as Revision;
 const valid=(v:unknown)=>!!v&&typeof v==="object"&&["mode","amount","currency","unit","vat","status"].every(k=>{const x=(v as Record<string,unknown>)[k];return x===null||typeof x==="string"});
 return ["rental","sale"].includes(r.kind)&&typeof r.code==="string"&&typeof r.machine_id==="string"&&Number.isSafeInteger(r.version)&&Number.isSafeInteger(r.base_version)&&Number.isSafeInteger(r.current_version)&&valid(r.payload)&&valid(r.live)?r:null;
}
export default async function OfferRevision({params,searchParams}:{params:Promise<{listingId:string}>;searchParams:Promise<{error?:string;saved?:string}>}){
 const staff=await requireStaffPage("content:publish");
 if(!staff.roles.some(r=>r==="owner"||r==="admin")) notFound();
 const {listingId}=await params;
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(listingId)) notFound();
 const query=await searchParams;
 const result=await staff.client.rpc("admin_offer_commercial_revision",{p_listing:listingId,p_action:"read",p_version:null,p_payload:null});
 const r=parse(result.data);
 if(r?.kind==="rental"&&!result.error) {
   const [preview,machine]=await Promise.all([
     readRentalMachinePhoto(staff.client,r.machine_id),
     staff.client.from("machines").select("model").eq("id",r.machine_id).maybeSingle()
   ]);
   const {data:rateRows}=await staff.client.from("listings")
     .select("amount,currency,price_unit,price_mode,vat_included")
     .eq("kind","rental")
     .eq("publication_status","published")
     .is("deleted_at",null)
     .not("amount","is",null)
     .order("updated_at",{ascending:false})
     .limit(200);
   const presets=(rateRows??[]).map(row=>({
     amount:row.amount==null?null:String(row.amount),
     currency:row.currency?.trim()??null,
     unit:row.price_unit??null,
     mode:row.price_mode??null,
     vat:row.vat_included==null?null:String(row.vat_included),
     status:null
   }));

   return <AdminFrame signedIn staff={{email:staff.email,roles:staff.roles}}>
     <RentalRevision key={listingId} revision={r} listingId={listingId} owner={staff.roles.includes("owner")} saved={!!query.saved} error={!!query.error}
       model={machine.data?.model??null} preview={preview} presets={presets}/>
   </AdminFrame>;
 }
 const hidden=(action:string)=><><input type="hidden" name="id" value={listingId}/><input type="hidden" name="version" value={r?.version??0}/><input type="hidden" name="action" value={action}/></>;
 return <AdminFrame signedIn staff={{email:staff.email,roles:staff.roles}}>
   {r?.kind==="sale"&&<nav aria-label="Навигационен път"><AdminText text="Администрация"/> / <Link href="/admin/workspace/sales"><AdminText text="Продажба"/></Link> / <AdminText text="Редакция на оферта"/></nav>}
   <Link className={styles.secondary} href={`/admin/workspace/${r?.kind==="sale"?"sales":"rentals"}`}><AdminText text="Назад към офертите"/></Link>
   <h1><OfferText text="Редакция на търговска оферта"/></h1>
   <p><AdminText text="Черновата остава в администрацията до публикуване от собственик."/></p>
   {!r||result.error?<p role="alert"><AdminText text="Редакцията не е достъпна. Проверете миграцията и правата."/></p>:<>
     <h2>{r.code}</h2>
     {query.error&&<p role="alert"><AdminText text="Промяната не беше записана. Обновете страницата и проверете данните."/></p>}
     {query.saved&&<p role="status"><AdminText text="Действието е изпълнено."/></p>}
     {r.base_version!==r.current_version&&<p role="alert"><AdminText text="Публикуваното досие е променено. Откажете черновата и започнете отново."/></p>}
     <section className={styles.section}><h2><OfferText text="Публикувани стойности"/></h2>
       <p>{r.live.amount??"—"} {r.live.currency??""} · {r.live.unit??"—"} · {r.live.status??"—"}</p>
     </section>
     <form action={offerRevisionAction} className={styles.form}>
       {hidden("save")}<input type="hidden" name="base" value={r.base_version}/>
       <fieldset className={styles.section}><legend><AdminText text="Цена и наличност"/></legend>
       <label className={styles.field}><AdminText text="Начин на ценообразуване"/><select className={styles.control} name="mode" defaultValue={r.payload.mode??""}>
         <OfferOption value="" text="Не е посочен"/><OfferOption value="fixed" text="Фиксирана цена"/><OfferOption value="from" text="Цена от"/><OfferOption value="on_request" text="По запитване"/>
       </select></label>
       <label className={styles.field}><AdminText text="Цена"/><input className={styles.control} name="amount" type="number" min="0" max="999999999999.99" step="0.01" defaultValue={r.payload.amount??""}/></label>
       <label className={styles.field}><AdminText text="Валута"/><input className={styles.control} name="currency" maxLength={3} pattern="[A-Za-z]{3}" defaultValue={r.payload.currency??""}/></label>
       <label className={styles.field}><AdminText text="Единица"/><input className={styles.control} name="unit" maxLength={80} defaultValue={r.payload.unit??""}/></label>
       <label className={styles.field}>ДДС<select className={styles.control} name="vat" defaultValue={r.payload.vat??""}><OfferOption value="" text="Не е посочено"/><OfferOption value="true" text="Включен"/><OfferOption value="false" text="Не е включен"/></select></label>
       <label className={styles.field}><AdminText text="Наличност"/><select className={styles.control} name="status" defaultValue={r.payload.status??"unknown"}>
         {(r.kind==="rental"?[["unknown","Не е определено"],["available","Наличен"],["reserved","Резервиран"],["rented","Отдаден под наем"],["unavailable","Неналичен"]]:[["unknown","Не е определено"],["available","Наличен"],["reserved","Резервиран"],["sold","Продаден"],["withdrawn","Оттеглен"]]).map(([v,label])=><OfferOption key={v} value={v} text={label}/>)}
       </select></label>
       </fieldset>
       <button className={styles.button} type="submit"><AdminText text="Запази чернова"/></button>
     </form>
     {r.version>0&&<div className={styles.section}>
       {staff.roles.includes("owner")&&<form action={offerRevisionAction}>{hidden("publish")}<button className={styles.button} disabled={r.base_version!==r.current_version}><AdminText text="Публикувай"/></button></form>}
       <form action={offerRevisionAction}>{hidden("discard")}<button className={styles.secondary}><AdminText text="Откажи черновата"/></button></form>
     </div>}
     <Link href={`/admin/workspace/machines/${r.machine_id}`} className={styles.secondary}><AdminText text="Отвори досието"/></Link>
   </>}
 </AdminFrame>;
}
