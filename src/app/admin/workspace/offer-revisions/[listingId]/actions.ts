"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";

export async function offerRevisionAction(form:FormData):Promise<void>{
 const access=await getStaffAccess("content:publish");
 if(!access.ok) redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const id=String(form.get("id")??"");
 const action=String(form.get("action")??"");
 const version=Number(form.get("version"));
 const path="/admin/workspace/offer-revisions/"+id;
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||!["save","publish","discard"].includes(action)||!Number.isSafeInteger(version)||version<0)
   redirect("/admin/workspace/rentals");
 const value=(key:string)=>String(form.get(key)??"").trim();
 const payload=action==="save"?{base_version:value("base"),mode:value("mode"),amount:value("amount"),currency:value("currency"),unit:value("unit"),vat:value("vat"),status:value("status")}:null;
 const {error}=await access.context.client.rpc("admin_offer_commercial_revision",{p_listing:id,p_action:action,p_version:version,p_payload:payload});
 if(error) redirect(path+"?error="+(error.code==="40001"?"conflict":error.code==="42501"?"denied":"invalid"));
 revalidatePath(path);
 revalidatePath("/admin/workspace/rentals");
 revalidatePath("/admin/workspace/sales");
 if(action==="publish"){
   revalidatePath("/admin/workspace/availability");
   revalidatePath("/[locale]/sales","page");
   revalidatePath("/[locale]/rentals","page");
   revalidatePath("/[locale]/sales/[machineId]","page");
   revalidatePath("/[locale]/rentals/specifications/[machineId]","page");
   revalidatePath("/[locale]/sales/category/[slug]","page");
   revalidatePath("/[locale]/rentals/category/[slug]","page");
 }
 redirect(path+"?saved="+action);
}
