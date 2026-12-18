"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";
import {QUOTE_PATH,QUOTE_UUID,QUOTE_LANGUAGES,quoteTerms,parseQuote} from "@/lib/admin/client-quote";

export async function clientQuoteAction(form:FormData):Promise<void>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const action=String(form.get("action")??"");
 const id=String(form.get("id")??"");
 const version=Number(form.get("version"));
 let data:unknown=null;
 if(action==="create"){
   const customer=String(form.get("customer_id")??""), listing=String(form.get("listing_id")??""), language=String(form.get("language")??"");
   if(!QUOTE_UUID.test(customer)||!QUOTE_UUID.test(listing)||!QUOTE_LANGUAGES.some(l=>l===language))redirect(QUOTE_PATH+"/new?error=invalid");
   data={customer_id:customer,listing_id:listing,language};
 }else{
   if(!QUOTE_UUID.test(id)||!["save","finalize"].includes(action)||!Number.isSafeInteger(version)||version<1)redirect(QUOTE_PATH);
   if(action==="save"){
    for(const key of ["quantity","rate","transport","included_hours","deposit","tax_rate"]){
      const value=form.get(key);
      if(typeof value==="string"&&/^\d+,\d+$/.test(value.trim()))form.set(key,value.trim().replace(",","."));
    }
    const terms=quoteTerms(form);
    const mode=String(form.get("tax_mode")??"");
    const rate=String(form.get("tax_rate")??"").trim();
    if(!terms||!["unconfirmed","bg_standard","reverse_charge","exempt","zero","custom"].includes(mode)||
      (mode==="custom"&&!/^(?:[0-9]{1,2}|100)(?:\.[0-9]{1,2})?$/.test(rate)))redirect(QUOTE_PATH+"/"+id+"?error=fields");
    data={...terms,tax_mode:mode,tax_rate:rate};
   }
 }
 const result=await access.context.client.rpc("admin_client_quote_rental",{p_action:action,p_id:action==="create"?null:id,p_version:action==="create"?null:version,p_data:data});
 const quote=parseQuote(result.data);
 if(result.error||!quote)redirect(action==="create"?QUOTE_PATH+"/new?error=unavailable":QUOTE_PATH+"/"+id+"?error="+(result.error?.code==="40001"?"conflict":result.error?.code==="22023"||result.error?.code==="22007"||result.error?.code==="22008"?"fields":"database"));
 revalidatePath(QUOTE_PATH);
 revalidatePath(QUOTE_PATH+"/"+quote.id);
 redirect(QUOTE_PATH+"/"+quote.id+"?saved="+action);
}
