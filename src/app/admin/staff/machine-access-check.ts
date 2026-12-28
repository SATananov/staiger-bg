import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function machineAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v12_machine_check",{p_key:"machines."+key});
 return !error&&data===true;
}
export async function requireMachineAccess(staff:StaffContext,key="read") {
 if(!await machineAllowed(staff,"read") || (key!=="read"&&!await machineAllowed(staff,key))) redirect("/admin/denied");
}
