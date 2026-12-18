"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";
import {QUOTE_UUID} from "@/lib/admin/client-quote";
import {rentalDocsPath} from "@/lib/admin/rental-documents";

export async function deleteRentalDocument(form:FormData):Promise<void>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const quoteId=String(form.get("quote_id")??""),id=String(form.get("id")??"");
 const version=Number(form.get("version")),number=String(form.get("number")??"").trim();
 if(!QUOTE_UUID.test(quoteId))redirect("/admin/workspace/client-quotes");
 const path=rentalDocsPath(quoteId);
 if(!QUOTE_UUID.test(id)||!Number.isSafeInteger(version)||version<1||!/^\d+$/.test(number))redirect(path+"?error=delete");
 const {error}=await access.context.client.rpc("admin_rental_document_delete",{p_quote_id:quoteId,p_id:id,p_version:version,p_number:number});
 if(error)redirect(path+"?error="+(error.code==="40001"?"conflict":"delete"));
 revalidatePath(path);
 redirect(path+"?deleted=1");
}
