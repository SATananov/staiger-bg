import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function settingsAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v19_settings_check",{p_key:"settings."+key});
 return !error&&data===true;
}
export async function requireSettingsAccess(staff:StaffContext) {
 if(!await settingsAllowed(staff,"read"))redirect("/admin/denied");
}
