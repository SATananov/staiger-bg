import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function emailAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v16_email_check",{p_key:"email."+key});
 return !error&&data===true;
}
export async function requireEmailAccess(staff:StaffContext) {
 if(!await emailAllowed(staff,"read"))redirect("/admin/denied");
}
