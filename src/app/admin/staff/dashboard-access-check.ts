import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function dashboardAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v21_dashboard_check",{p_key:"dashboard."+key});
 return !error&&data===true;
}
export async function requireDashboardAccess(staff:StaffContext) {
 if(!await dashboardAllowed(staff,"read"))redirect("/admin/denied");
}
