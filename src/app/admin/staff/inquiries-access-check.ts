import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function inquiriesAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v17_inquiries_check",{p_key:"inquiries."+key});
 return !error&&data===true;
}
export async function requireInquiriesAccess(staff:StaffContext) {
 if(!await inquiriesAllowed(staff,"read"))redirect("/admin/denied");
}
