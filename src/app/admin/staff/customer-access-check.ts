import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function requireCustomerAccess(staff:StaffContext,required="read") {
 const check=async (key:string)=>{
  const {data,error}=await staff.client.rpc("staff_v11_customer_check",{p_key:"customers."+key});
  return !error&&data===true;
 };
 if(!await check("read") || (required!=="read"&&!await check(required))) redirect("/admin/denied");
 const [create,edit,archive,remove]=await Promise.all([check("create"),check("edit"),check("archive"),check("delete")]);
 return {create,edit,archive,remove};
}
