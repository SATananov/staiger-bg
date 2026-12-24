"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {SERVICE_PATH,UUID} from "./model";

export async function saveServiceRequestReply(form:FormData):Promise<void>{
 const staff=await requireStaffPage("customers:manage");
 const id=String(form.get("order_id")??"");
 if(!UUID.test(id))redirect(SERVICE_PATH);
 const value=(key:string)=>String(form.get(key)??"").trim();
 const {error}=await staff.client.rpc("admin_service_request_reply",{p_action:"save",p_order_id:id,
  p_data:{date:value("date"),time:value("time"),email:value("email"),phone:value("phone"),
   subject:value("subject"),message:value("message"),language:value("language")}});
 const path=SERVICE_PATH+"/"+id;
 if(error)redirect(path+"?reply=error#client-reply");
 revalidatePath(path);
 redirect(path+"?reply=saved#client-reply");
}
