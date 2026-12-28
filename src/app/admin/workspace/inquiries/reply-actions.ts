"use server";
import {inquiriesAllowed,requireInquiriesAccess} from "@/app/admin/staff/inquiries-access-check";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {listingUuid} from "@/lib/rental-requests/model";
export async function saveBusinessReply(form:FormData):Promise<void>{
 const staff=await requireStaffPage("customers:manage");
 await requireInquiriesAccess(staff);
 if(!await inquiriesAllowed(staff,"reply"))redirect("/admin/denied");
 const enquiry=String(form.get("enquiry")??""),id=String(form.get("id")??""),token=String(form.get("token")??"");
 if(!listingUuid.test(enquiry)||!listingUuid.test(token)||(id&&!listingUuid.test(id)))redirect("/admin/workspace/inquiries");
 const finish=(result:string):never=>redirect("/admin/workspace/inquiries?id="+enquiry+"&result="+result);
 const action=String(form.get("action")??""),subject=String(form.get("subject")??"").trim(),body=String(form.get("body")??"").trim(),version=String(form.get("version")??"");
 if(action==="send"&&!await inquiriesAllowed(staff,"send"))redirect("/admin/denied");
 if(!["save","send"].includes(action)||subject.length>200||/[\r\n]/.test(subject)||body.length>12000||
  (action==="send"&&(!subject||!body))||(id&&!/^\d{1,9}$/.test(version)))finish("replyInvalid");
 const {error}=await staff.client.rpc("admin_business_replies",{p_action:action,p_enquiry:enquiry,p_id:id||null,p_data:{subject,body,version,token}});
 if(error)finish(error.code==="40001"?"replyConflict":"replyError");
 revalidatePath("/admin/workspace/inquiries");
 finish(action==="send"?"queued":"draftSaved");
}
