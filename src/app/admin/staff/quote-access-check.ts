import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function requireQuoteAccess(staff:StaffContext,required="read") {
 const check=async (key:string)=>{
  const {data,error}=await staff.client.rpc("staff_v10_quote_check",{p_key:"quotes."+key});
  return !error&&data===true;
 };
 if(!await check("read") || (required!=="read"&&!await check(required))) redirect("/admin/denied");
 const [manage,finalize,remove,docManage,docFinalize,docDelete]=await Promise.all([
  check("manage"),check("finalize"),check("delete"),check("documents.manage"),
  check("documents.finalize"),check("documents.delete")
 ]);
 return {manage,finalize,remove,docManage,docFinalize,docDelete};
}
