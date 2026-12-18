"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";
import {QUOTE_UUID} from "@/lib/admin/client-quote";
import {RENTAL_KINDS,rentalDocsPath} from "@/lib/admin/rental-documents";

export async function createRentalBundle(form:FormData):Promise<void>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const quoteId=String(form.get("quote_id")??""),requestId=String(form.get("request_id")??"");
 if(!QUOTE_UUID.test(quoteId))redirect("/admin/workspace/client-quotes");
 const path=rentalDocsPath(quoteId);
 const selected=form.getAll("kind").map(String);
 const kinds=RENTAL_KINDS.filter(k=>selected.includes(k));
 if(!QUOTE_UUID.test(requestId)||!kinds.length||kinds.length!==selected.length)redirect(path+"?error=selection");
 const {data,error}=await access.context.client.rpc("admin_rental_bundle",{p_quote_id:quoteId,p_request_id:requestId,p_kinds:kinds});
 if(error||!Array.isArray(data)||data.length!==kinds.length||data.some(id=>typeof id!=="string"||!QUOTE_UUID.test(id)))
  redirect(path+"?error=bundle");
 revalidatePath(path);
 redirect(path+"?created="+data.length);
}
