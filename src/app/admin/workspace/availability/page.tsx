import {readOfferPreviews} from "../machines/offer-visual";
import {requireStaffPage} from "@/lib/admin/access";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {CalendarWorkspace,type CalendarMachine,type CalendarEntry} from "./workspace";
export default async function Availability({searchParams}:{searchParams:Promise<{error?:string;saved?:string;listing?:string;date?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 if(!staff.roles.some(r=>r==="owner"||r==="admin"))return <AdminFrame signedIn staff={staff}><Feedback>Нужни са права на администратор.</Feedback></AdminFrame>;
 const [query,overview,entries]=await Promise.all([searchParams,staff.client.rpc("admin_calendar_overview"),staff.client.rpc("admin_calendar_list")]);
 const machines=(overview.data??[]) as CalendarMachine[];
 const previews=await readOfferPreviews(staff.client,machines.map(m=>m.machine_id));

 const listing=query.listing&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(query.listing)?query.listing:"";
 const date=query.date&&/^\d{4}-\d{2}-\d{2}$/.test(query.date)&&
  !Number.isNaN(Date.parse(query.date+"T12:00:00Z"))&&new Date(query.date+"T12:00:00Z").toISOString().slice(0,10)===query.date?query.date:"";
 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Sofia"}).format(new Date());
 return <AdminFrame signedIn staff={staff}>
  {query.error&&<Feedback>{query.error==="overlap"?"Периодът се застъпва с друг запис. Използвайте ръчна корекция само при необходимост.":"Проверете датите и статуса."}</Feedback>}
  {query.saved&&<Feedback ok>Промяната е запазена.</Feedback>}
  {(overview.error||entries.error)?<Feedback>Календарът временно не е достъпен.</Feedback>:
   <CalendarWorkspace machines={machines.map(m=>({...m,preview:previews.has(m.machine_id)?{...previews.get(m.machine_id)!,machineId:m.machine_id}:undefined}))} entries={(entries.data??[]) as CalendarEntry[]} today={today} initialListing={listing} initialDate={date} key={JSON.stringify(query)}/>}
 </AdminFrame>;
}

/* STAIGER_MACHINE_UNIFIED */
