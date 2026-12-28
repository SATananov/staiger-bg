import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function requireServiceAccess(staff:StaffContext,area:"orders"|"requests",action="read") {
 const check=async (key:string)=>{
  const {data,error}=await staff.client.rpc("staff_v9_service_check",{p_key:"service."+key});
  return !error&&data===true;
 };
 if(!await check(area+".read") || (action!=="read"&&!await check(area+"."+action))) redirect("/admin/denied");
 const [orderManage,complete,reply,requestManage]=await Promise.all([
  check("orders.manage"),check("orders.complete"),check("orders.reply"),check("requests.manage")
 ]);
 return {orderManage,complete,reply,requestManage};
}
