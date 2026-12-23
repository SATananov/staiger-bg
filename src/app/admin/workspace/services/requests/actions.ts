"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {UUID,SERVICE_PATH} from "../model";

export async function handleServiceRequest(form:FormData):Promise<void>{
 const staff=await requireStaffPage("customers:manage");
 const id=String(form.get("id")??""),action=String(form.get("action")??"");
 const path=SERVICE_PATH+"/requests";
 if(!UUID.test(id)||!["convert","reject"].includes(action))redirect(path+"?error=invalid");
 const customer=String(form.get("customer_id")??""),listing=String(form.get("listing_id")??"");
 const code=String(form.get("machine_code")??"").trim(),reason=String(form.get("reason")??"").trim();
 if(action==="convert"&&((customer&&!UUID.test(customer))||(listing&&!UUID.test(listing))||code.length>100))
  redirect(path+"?id="+id+"&error=invalid");
 if(action==="reject"&&(!reason||reason.length>1000))redirect(path+"?id="+id+"&error=invalid");
 const {data,error}=await staff.client.rpc("admin_service_requests",{p_action:action,p_id:id,
  p_data:action==="convert"?{customer_id:customer,listing_id:listing,machine_code:code}:{reason}});
 if(error||!data)redirect(path+"?id="+id+"&error="+(error?.code==="40001"?"conflict":"invalid"));
 revalidatePath(path);revalidatePath(SERVICE_PATH);revalidatePath("/admin/notifications");
 const order=(data as {order_id?:string}).order_id;
 if(order&&UUID.test(order))redirect(SERVICE_PATH+"/"+order+"?saved=create");
 redirect(path+"?status=all");
}
