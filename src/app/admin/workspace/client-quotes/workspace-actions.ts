"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";
import {QUOTE_PATH,QUOTE_UUID} from "@/lib/admin/client-quote";

export async function quoteWorkspaceAction(form:FormData):Promise<void>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const id=String(form.get("id")??"");
 const action=String(form.get("action")??"");
 const version=Number(form.get("version"));
 if(!QUOTE_UUID.test(id)||!["revise","delete"].includes(action)||!Number.isSafeInteger(version)||version<1)redirect(QUOTE_PATH);
 if(action==="delete"&&form.get("confirm")!=="yes")redirect(QUOTE_PATH+"/"+id+"?error=confirmation");
 const {data,error}=await access.context.client.rpc("admin_quote_workspace",{p_action:action,p_id:id,p_version:version});
 if(error)redirect(QUOTE_PATH+"/"+id+"?error="+(error.code==="40001"?"conflict":"database"));
 revalidatePath(QUOTE_PATH);
 revalidatePath(QUOTE_PATH+"/"+id);
 if(action==="delete"&&data?.deleted===true)redirect(QUOTE_PATH+"?deleted=1");
 if(action==="revise"&&typeof data?.id==="string"&&QUOTE_UUID.test(data.id))redirect(QUOTE_PATH+"/"+data.id+"?saved=revision");
 redirect(QUOTE_PATH+"/"+id+"?error=database");
}
