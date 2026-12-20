"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";
const path="/admin/workspace/availability";
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export async function saveCalendarEvent(form:FormData):Promise<void>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 if(!access.context.roles.some(r=>r==="owner"||r==="admin"))redirect("/admin/denied");
 const listing=String(form.get("listing")??""),event=String(form.get("event")??"");
 const status=String(form.get("status")??""),start=String(form.get("start")??""),end=String(form.get("end")??"");
 if(!uuid.test(listing)||(event&&!uuid.test(event))||!["reserved","rented","repair","sold","available","closed"].includes(status)||
 !/^\d{4}-\d{2}-\d{2}$/.test(start)||(end&&!/^\d{4}-\d{2}-\d{2}$/.test(end)))redirect(path+"?error=fields");
 if(form.get("override")==="on"){
  const result=await access.context.client.rpc("admin_calendar_override",{p_listing:listing,p_status:status,p_start:start,p_end:end||null});
  if(result.error)redirect(path+"?error=fields");
  revalidatePath(path);revalidatePath("/[locale]","layout");
  redirect(path+"?saved=1");
 }
 const result=await access.context.client.rpc("admin_calendar_event",{p_listing:listing,p_event:event||null,p_status:status,p_start:start,p_end:end||null});
 if(result.error)redirect(path+"?error="+(result.error.code==="23P01"?"overlap":"fields"));
 revalidatePath(path);revalidatePath("/[locale]","layout");
 redirect(path+"?saved=1");
}
