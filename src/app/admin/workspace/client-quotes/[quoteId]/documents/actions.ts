"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";
import {QUOTE_UUID} from "@/lib/admin/client-quote";
import {RENTAL_FIELDS,RENTAL_KINDS,parseRentalDocument,rentalDocsPath} from "@/lib/admin/rental-documents";

export async function rentalDocumentAction(form:FormData):Promise<void>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const quoteId=String(form.get("quote_id")??""), id=String(form.get("id")??"");
 const action=String(form.get("action")??""), version=Number(form.get("version"));
 if(!QUOTE_UUID.test(quoteId))redirect("/admin/workspace/client-quotes");
 const path=rentalDocsPath(quoteId);
 if(!["create","save","finalize"].includes(action))redirect(path+"?error=invalid");
 if(action!=="create"&&(!QUOTE_UUID.test(id)||!Number.isSafeInteger(version)||version<1))redirect(path+"?error=invalid");
 if(action==="finalize"&&form.get("confirm_finalize")!=="yes")redirect(path+"/"+id+"?error=invalid");
 let data:Record<string,unknown>|null=null;
 if(action==="create"){
  const kind=String(form.get("kind")??"");
  if(!RENTAL_KINDS.some(k=>k===kind))redirect(path+"?error=invalid");
  data={kind};
 }else if(action==="save"){
  const fields=Object.fromEntries(RENTAL_FIELDS.map(k=>[k,String(form.get(k)??"").trim()]));
  if(Object.values(fields).some(v=>v.length>8000))redirect(path+"/"+id+"?error=invalid");
  data={fields};
 }
 if(action==="save"||action==="finalize"){
  let assignments:unknown=[];
  if(action==="save"){
   try{assignments=JSON.parse(String(form.get("assignments")??"null"));}catch{redirect(path+"/"+id+"?error=invalid");}
   if(!Array.isArray(assignments)||assignments.length>100)redirect(path+"/"+id+"?error=invalid");
  }
  const result=await access.context.client.rpc("admin_rental_document_staff",{p_action:action,p_quote_id:quoteId,
   p_id:id,p_version:version,p_data:action==="save"?{...data,assignments}:null});
  const doc=parseRentalDocument(result.data);
  if(result.error||!doc)redirect(path+"/"+id+"?error=invalid");
  revalidatePath(path);
  redirect(path+"/"+doc.id+"?saved="+action);
 }
 const result=await access.context.client.rpc("admin_rental_document",{p_action:action,p_quote_id:quoteId,
  p_id:action==="create"?null:id,p_version:action==="create"?null:version,p_data:data});
 const doc=parseRentalDocument(result.data);
 if(result.error||!doc)redirect((action==="create"?path:path+"/"+id)+"?error=invalid");
 revalidatePath(path);
 redirect(path+"/"+doc.id+"?saved="+action);
}
