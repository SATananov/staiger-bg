import "server-only";
import type {StaffContext} from "./access";
import {visibleAdminNavigation,type AdminNavGroup} from "./phase07-navigation";
import {photoGranted,photoOffice} from "./photo-intake-storage";

type Check=[string,string];
const machine:Check=["staff_v12_machine_check","machines.read"];
const pages:Check=["staff_v20_pages_check","pages.read"];
const checks:Record<string,Check>={
 "/admin":["staff_v21_dashboard_check","dashboard.read"],
 "/admin/workspace/rental-requests":["staff_v7_rental_check","rentals.requests.read"],
 "/admin/workspace/availability":["staff_v8_calendar_check","calendar.read"],
 "/admin/workspace/services/requests":["staff_v9_service_check","service.requests.read"],
 "/admin/workspace/inquiries":["staff_v17_inquiries_check","inquiries.read"],
 "/admin/workspace/rentals":machine,
 "/admin/workspace/machines":machine,
 "/admin/workspace/sales":machine,
 "/admin/workspace/categories":machine,
 "/admin/workspace/machine-drafts":machine,
 "/admin/workspace/machine-photos":["staff_v12_machine_check","machines.media"],
 "/admin/workspace/client-quotes":["staff_v10_quote_check","quotes.read"],
 "/admin/workspace/customers":["staff_v11_customer_check","customers.read"],
 "/admin/workspace/services":["staff_v9_service_check","service.orders.read"],
 "/admin/workspace/email-center":["staff_v16_email_check","email.read"],
 "/admin/workspace/documents":["staff_v13_document_check","documents.read"],
 "/admin/workspace/register":["staff_v14_registry_check","registry.read"],
 "/admin/workspace/pages":pages,
 "/admin/workspace/translations":pages,
 "/admin/staff":["staff_v22_staff_check","staff.read"],
 "/admin/audit":["staff_v22_staff_check","staff.read"],
};
export async function navigationFor(staff:StaffContext):Promise<AdminNavGroup[]>{
 const photoPath="/admin/workspace/photo-intake";
 if(staff.photoOnly)return [{label:"Машини",items:[{label:"Предложения за снимки",href:photoPath}]}];
 const groups=visibleAdminNavigation(staff.roles);
 const unique=[...new Map(Object.values(checks).map(c=>[c.join("|"),c] as const)).values()];
 const results=await Promise.all(unique.map(async ([fn,key])=>{
  try{const r=await staff.client.rpc(fn,{p_key:key});return [fn+"|"+key,!r.error&&r.data===true] as const;}
  catch{return [fn+"|"+key,false] as const;}
 }));
 const allowed=new Map(results);
 const photoAccess=await Promise.all([photoOffice(staff).catch(()=>false),photoGranted(staff.userId).catch(()=>false)]);
 return groups.map(g=>({...g,items:g.items.filter(i=>{
  if(i.href===photoPath)return photoAccess.some(Boolean);
  const check=checks[i.href];
  return !check||allowed.get(check.join("|"))===true;
 })})).filter(g=>g.items.length>0);
}
