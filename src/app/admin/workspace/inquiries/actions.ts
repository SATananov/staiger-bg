"use server";
import {inquiriesAllowed,requireInquiriesAccess} from "@/app/admin/staff/inquiries-access-check";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {listingUuid} from "@/lib/rental-requests/model";
export async function saveInquiry(form:FormData):Promise<void>{
 const staff=await requireStaffPage("customers:manage");
 await requireInquiriesAccess(staff);
 if(!await inquiriesAllowed(staff,"process"))redirect("/admin/denied");
 const id=String(form.get("id")??"");
 if(!listingUuid.test(id))redirect("/admin/workspace/inquiries");
 const status=String(form.get("status")??""),note=String(form.get("note")??"").trim(),version=String(form.get("version")??"");
 const finish=(result:string):never=>redirect("/admin/workspace/inquiries?id="+id+"&result="+result);
 if(!["new","processing","answered","closed"].includes(status)||note.length>4000||!/^\d{1,9}$/.test(version))finish("invalid");
 const {error}=await staff.client.rpc("admin_business_inquiries",{p_action:"save",p_id:id,p_data:{status,note,version}});
 if(error)finish(error.code==="40001"?"conflict":"error");
 revalidatePath("/admin/workspace/inquiries");
 finish("saved");
}
