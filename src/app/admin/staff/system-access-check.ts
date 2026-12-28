import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function systemAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v22_staff_check",{p_key:"staff."+key});
 return !error&&data===true;
}
export async function requireSystemAccess(staff:StaffContext) {
 if(!await systemAllowed(staff,"read"))redirect("/admin/denied");
}
