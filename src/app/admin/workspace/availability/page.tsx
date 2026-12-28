import {requireCalendarAccess} from "@/app/admin/staff/calendar-access-check";
import Link from "next/link";
import layout from "./availability-header.module.css";
import workspaceStyles from "./workspace.module.css";
import {BulkAvailability} from "./bulk-availability";
import {ReturnReview} from "./return-review";
import {readOfferPreviews} from "../machines/offer-visual";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {CalendarWorkspace,type CalendarMachine,type CalendarEntry} from "./workspace";
import {AvailabilityInventoryViews,type InventoryRow,type InventoryScope} from "./inventory-views";
export default async function Availability({searchParams}:{searchParams:Promise<{error?:string;saved?:string;listing?:string;date?:string;scope?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 if(!staff.roles.some(r=>r==="owner"||r==="admin"))return <AdminFrame signedIn staff={staff}><Feedback>Нужни са права на администратор.</Feedback></AdminFrame>;
 const calendarAccess=await requireCalendarAccess(staff);
 const [query,overview,entries,inventory]=await Promise.all([searchParams,staff.client.rpc("admin_calendar_overview"),
  staff.client.rpc("admin_calendar_list"),staff.client.rpc("admin_calendar_inventory_views")]);
 const machines=(overview.data??[]) as CalendarMachine[];
 const previews=await readOfferPreviews(staff.client,machines.map(m=>m.machine_id));

 const listing=query.listing&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(query.listing)?query.listing:"";
 const date=query.date&&/^\d{4}-\d{2}-\d{2}$/.test(query.date)&&
  !Number.isNaN(Date.parse(query.date+"T12:00:00Z"))&&new Date(query.date+"T12:00:00Z").toISOString().slice(0,10)===query.date?query.date:"";
 const scope:InventoryScope=query.scope==="sale"||query.scope==="unpublished"?query.scope:"rental";
 const inventoryRows=(Array.isArray(inventory.data)?inventory.data:[]) as InventoryRow[];
 const listingsByMachine=new Map(inventoryRows.map(row=>[row.machine_id,row.listings]));
 const prepared=machines.map(m=>({...m,preview:previews.has(m.machine_id)?{...previews.get(m.machine_id)!,machineId:m.machine_id}:undefined,
  listings:listingsByMachine.get(m.machine_id)??[]}));
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Sofia"}).format(new Date());
 return <AdminFrame signedIn staff={staff}>
  {scope==="rental"&&<header className={layout.header}>
   <div><h1>Наличност и календар</h1><p>Проверете свободните периоди или отворете календарния запис за машина.</p></div>
   <Link href="/admin/workspace/rental-requests" className={workspaceStyles.navigationLink}>Заявки за наем →</Link>
  </header>}
  {query.error&&<Feedback>{query.error==="bulk"?"Груповата промяна не е записана. Проверете статуса, правата и календарните периоди на избраните машини.":query.error==="overlap"?"Периодът се застъпва с друг запис. Използвайте ръчна корекция само при необходимост.":"Проверете датите и статуса."}</Feedback>}
  {query.saved&&<Feedback ok>{query.saved==="bulk"?"Груповата промяна е запазена.":"Промяната е запазена."}</Feedback>}
  {!overview.error&&!entries.error&&!listing&&<><ReturnReview canComplete={calendarAccess.complete} machines={prepared} entries={(entries.data??[]) as CalendarEntry[]} today={today}/>{scope==="rental"&&calendarAccess.bulk&&calendarAccess.manage&&<BulkAvailability machines={prepared.filter(m=>m.listings.some(l=>l.kind==="rental"&&l.is_public&&l.id===m.listing_id))}/>}</>}
  {(overview.error||entries.error)?<Feedback>Календарът временно не е достъпен.</Feedback>:
   inventory.error?<><Feedback>Новите изгледи изискват миграцията за календара. Показан е досегашният изглед.</Feedback>
    <CalendarWorkspace access={calendarAccess} machines={prepared} entries={(entries.data??[]) as CalendarEntry[]} today={today} initialListing={listing} initialDate={date} key={JSON.stringify(query)}/></>:
   <AvailabilityInventoryViews access={calendarAccess} machines={prepared} entries={(entries.data??[]) as CalendarEntry[]} today={today}
    scope={scope} initialListing={listing} initialDate={date}/>}
 </AdminFrame>;
}

/* STAIGER_MACHINE_UNIFIED */
