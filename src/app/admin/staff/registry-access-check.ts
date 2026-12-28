import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function registryAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v14_registry_check",{p_key:"registry."+key});
 return !error&&data===true;
}
export async function requireRegistryAccess(staff:StaffContext) {
 if(!await registryAllowed(staff,"read")) redirect("/admin/denied");
}
