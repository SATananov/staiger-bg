"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {requireStaffPage} from "@/lib/admin/access";
import {listingUuid} from "@/lib/rental-requests/model";
export async function retryEmail(form:FormData){
 const staff=await requireStaffPage("customers:manage");
 const id=String(form.get("id")??"");
 if(!listingUuid.test(id))return;
 const {data,error}=await staff.client.rpc("admin_email_center_retry",{p_id:id});
 revalidatePath("/admin/workspace/email-center");
 redirect("/admin/workspace/email-center?retry="+(!error&&data===true?"ok":"failed"));
}
