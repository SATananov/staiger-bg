"use server";
import {getStaffAccess} from "@/lib/admin/access";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function removeMachine(form:FormData):Promise<void>{
 const access=await getStaffAccess("content:publish");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 if(!access.context.roles.includes("owner"))redirect("/admin/denied");
 const id=String(form.get("machineId")??""),version=Number(form.get("rowVersion")),operation=String(form.get("operation")??"");
 if(!uuid.test(id)||!Number.isSafeInteger(version)||version<1||!["archive","restore","purge"].includes(operation))redirect("/admin/workspace/machines");
 const result=operation==="purge"
  ? await access.context.client.rpc("owner_purge_archived_machine",{p_machine_id:id,p_expected_version:version,p_catalog_number:String(form.get("confirmation")??"")})
  : await access.context.client.rpc("owner_set_machine_archived",{p_machine_id:id,p_expected_version:version,p_archived:operation==="archive"});
 const base="/admin/workspace/machines/"+id;
 if(result.error)redirect(base+"?removal_error="+(result.error.code==="23503"?"linked":result.error.code==="40001"?"conflict":"failed"));
 revalidatePath("/admin/workspace/machines"); revalidatePath(base); revalidatePath("/[locale]","layout");
 redirect(operation==="purge"?"/admin/workspace/machines":base+"?tab=overview");
}
