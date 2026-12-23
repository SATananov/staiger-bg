"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";
import {listingUuid} from "@/lib/rental-requests/model";
const path="/admin/workspace/rental-requests";
export async function handleRentalRequest(form:FormData):Promise<void>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)redirect(access.reason==="mfa_required"?"/admin/mfa":"/admin/denied");
 const id=String(form.get("id")??""),action=String(form.get("action")??"");
 if(!listingUuid.test(id)||!["quote","reject"].includes(action))redirect(path);
 const customer=String(form.get("customer_id")??""),language=String(form.get("language")??"bg-BG");
 const reason=String(form.get("reason")??"").trim();
 if(action==="quote"&&(!listingUuid.test(customer)||!["bg-BG","en-GB","el-GR","sr-Latn-RS"].includes(language))||
  action==="reject"&&(!reason||reason.length>1000))redirect(path+"?id="+id+"&error=fields");
 const result=await access.context.client.rpc("admin_rental_requests",{p_action:action,p_id:id,p_data:{customer_id:customer,language,reason}});
 if(result.error)redirect(path+"?id="+id+"&error=action");
 revalidatePath(path);revalidatePath("/admin/notifications");
 const quote=(result.data as {quote_id?:string}|null)?.quote_id;
 if(action==="quote"&&quote&&listingUuid.test(quote))redirect("/admin/workspace/client-quotes/"+quote);
 redirect(path+"?id="+id+"&saved=1");
}
