import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function pagesAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v20_pages_check",{p_key:"pages."+key});
 return !error&&data===true;
}
export async function requirePagesAccess(staff:StaffContext) {
 if(!await pagesAllowed(staff,"read"))redirect("/admin/denied");
}
