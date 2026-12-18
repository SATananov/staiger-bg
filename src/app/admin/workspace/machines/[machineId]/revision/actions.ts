"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export async function machineTextRevisionAction(form:FormData):Promise<void>{
 const access=await getStaffAccess("content:publish");
 if(!access.ok) redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const id=String(form.get("machineId")??"");
 const action=String(form.get("action")??"");
 const version=Number(form.get("version"));
 const base=String(form.get("baseVersion")??"");
 if(!uuid.test(id)||!["save","publish","discard"].includes(action)||!Number.isSafeInteger(version)||version<0)
   redirect("/admin/workspace/machines");
 let items:unknown[]=[];
 if(action==="save"){
   const raw=form.get("items");
   try {items=JSON.parse(typeof raw==="string"?raw:"");} catch {redirect(`/admin/workspace/machines/${id}/revision?error=invalid`);}
   if(!Array.isArray(items)||items.length>100) redirect(`/admin/workspace/machines/${id}/revision?error=invalid`);
   // Each text is submitted as a separate field. Identity comes from the
   // server-rendered snapshot and is independently checked by the database.
   items=items.map((entry)=>{
     if(!entry||typeof entry!=="object") return null;
     const row=entry as Record<string,unknown>;
     const title=form.get("title_"+String(row.id));
     const description=form.get("description_"+String(row.id));
     return {...row,title:typeof title==="string"?title:"",description:typeof description==="string"?description:""};
   });
 }
 const {error}=await access.context.client.rpc("admin_v87_machine_text_revision",{
   p_machine:id,p_action:action,p_version:version,p_payload:action==="save"?{base_version:base,items}:null
 });
 if(error) redirect(`/admin/workspace/machines/${id}/revision?error=${error.code==="40001"?"conflict":error.code==="42501"?"denied":"invalid"}`);
 revalidatePath(`/admin/workspace/machines/${id}`);
 if(action==="publish") {
   revalidatePath("/[locale]/sales","page");
   revalidatePath("/[locale]/rentals","page");
   revalidatePath("/[locale]/sales/[machineId]","page");
   revalidatePath("/[locale]/rentals/specifications/[machineId]","page");
   revalidatePath("/[locale]/sales/category/[slug]","page");
   revalidatePath("/[locale]/rentals/category/[slug]","page");
 }
 redirect(`/admin/workspace/machines/${id}/revision?saved=${action}`);
}
