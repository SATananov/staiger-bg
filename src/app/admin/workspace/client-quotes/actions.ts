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
   if(action==="finalize"&&form.get("confirm_finalize")!=="yes")redirect(QUOTE_PATH+"/"+id+"?error=fields");
   if(action==="save"){
    for(const key of ["quantity","rate","transport","included_hours","deposit","tax_rate","operator_rate","operator_quantity"]){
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
 let shouldSync=true;
 if(action==="finalize"){
  const meta=await access.context.client.rpc("admin_quote_workspace",{p_action:"read",p_id:quote.id,p_version:null});
  // A revision must never create a second calendar booking for the original period.
  shouldSync=!meta.error&&!meta.data?.parent_id;
  if(meta.error){revalidatePath(QUOTE_PATH);redirect(QUOTE_PATH+"/"+quote.id+"?calendar_error=1");}
 }
 if(action==="finalize"&&shouldSync&&!await syncFinalQuote(quote.id)) {
  revalidatePath(QUOTE_PATH);
  redirect(QUOTE_PATH+"/"+quote.id+"?calendar_error=1");
 }
 revalidatePath(QUOTE_PATH);
 revalidatePath(QUOTE_PATH+"/"+quote.id);
 redirect(QUOTE_PATH+"/"+quote.id+"?saved="+action);
}


// A finalized quotation is planned work. Staff confirm the actual handover in the calendar.
async function syncFinalQuote(id:string):Promise<boolean>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok||!access.context.roles.some(r=>r==="owner"||r==="admin"))return false;
 const meta=await access.context.client.rpc("admin_quote_workspace",{p_action:"read",p_id:id,p_version:null});
 if(meta.error||meta.data?.parent_id)return false;
 const read=await access.context.client.rpc("admin_client_quote_rental",{p_action:"read",p_id:id,p_version:null,p_data:null});
 const q=parseQuote(read.data);
 if(read.error||!q||q.state!=="final")return false;
 const kind=q.snapshot.machine.kind;
 if(kind!=="rental"&&kind!=="sale")return false;
 const listing=await access.context.client.from("listings").select("id,kind")
  .eq("listing_code",q.snapshot.machine.code).eq("kind",kind).is("deleted_at",null).maybeSingle();
 if(listing.error||!listing.data)return false;
 const start=q.terms.start?.slice(0,10)||null,end=q.terms.end?.slice(0,10)||null;
 const link=await access.context.client.rpc("admin_calendar_link_quote",{p_quote:id,p_listing:listing.data.id});
 if(link.error)return false;
 const plan=await access.context.client.rpc("admin_calendar_plan_quote",{p_quote:id,p_start:start,p_end:end});
 return !plan.error;
}
export async function syncQuoteCalendar(form:FormData):Promise<void>{
 const id=String(form.get("id")??"");
 if(!QUOTE_UUID.test(id))redirect(QUOTE_PATH);
 const ok=await syncFinalQuote(id);
 revalidatePath("/admin/workspace/availability");
 redirect(QUOTE_PATH+"/"+id+(ok?"?calendar_saved=1":"?calendar_error=1"));
}
