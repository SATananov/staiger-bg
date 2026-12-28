import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function requireCalendarAccess(staff:StaffContext) {
 const check=async (action:string)=>{
  const {data,error}=await staff.client.rpc("staff_v8_calendar_check",{p_key:"calendar."+action});
  return !error&&data===true;
 };
 const [read,manage,complete,bulk]=await Promise.all([check("read"),check("manage"),check("complete"),check("bulk")]);
 if(!read) redirect("/admin/denied");
 return {manage,complete,bulk};
}
