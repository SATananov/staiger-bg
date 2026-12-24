"use server";
import {revalidatePath} from "next/cache";
import {redirect} from "next/navigation";
import {getStaffAccess} from "@/lib/admin/access";

export async function discardMachineDraft(form:FormData):Promise<void> {
 const access=await getStaffAccess("content:draft");
 if(!access.ok) redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const id=String(form.get("id")??""), kind=String(form.get("kind")??"");
 const version=Number(form.get("version"));
 const path="/admin/workspace/machine-drafts";
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
   || !["machine","rental","sale"].includes(kind)||!Number.isSafeInteger(version)||version<1)
   redirect(path+"?error=invalid");
 const {error}=await access.context.client.rpc("admin_discard_machine_draft",{
   p_kind:kind,p_id:id,p_expected_version:version
 });
 if(error) redirect(path+"?error="+(error.code==="40001"?"conflict":error.code==="42501"?"rights":error.code==="55000"?"blocked":"invalid"));
 revalidatePath(path);
 revalidatePath("/admin/workspace/machines");
 revalidatePath("/admin/workspace/availability");
 redirect(path+"?discarded=1");
}

export async function editListingDraft(form:FormData):Promise<void> {
 const access=await getStaffAccess("content:draft");
 if(!access.ok) redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const id=String(form.get("id")??""), version=Number(form.get("version"));
 const path="/admin/workspace/machine-drafts";
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!Number.isSafeInteger(version)||version<1)
   redirect(path+"?error=invalid");
 const {error}=await access.context.client.rpc("admin_edit_listing_draft",{
   p_id:id,p_expected_version:version,p_title:String(form.get("title")??"").trim(),
   p_description:String(form.get("description")??"").trim()
 });
 if(error) redirect(path+"/"+id+"?error="+(error.code==="40001"?"conflict":error.code==="42501"?"rights":"invalid"));
 revalidatePath(path);
 redirect(path+"?saved=1");
}
