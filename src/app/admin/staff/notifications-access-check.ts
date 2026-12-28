import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function notificationsAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v18_notifications_check",{p_key:"notifications."+key});
 return !error&&data===true;
}
export async function requireNotificationsAccess(staff:StaffContext) {
 if(!await notificationsAllowed(staff,"read"))redirect("/admin/denied");
}
