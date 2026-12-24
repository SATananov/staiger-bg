"use server";
import {revalidatePath} from "next/cache";
import {getStaffAccess} from "@/lib/admin/access";
import {listingUuid} from "@/lib/rental-requests/model";
export type ReplyState={status:"idle"|"saved"|"error";message:string};
export async function saveRentalReply(_previous:ReplyState,form:FormData):Promise<ReplyState>{
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)return {status:"error",message:"Нямате достъп до това действие."};
 const get=(k:string)=>String(form.get(k)??"").trim(),id=get("id");
 if(!listingUuid.test(id))return {status:"error",message:"Невалидно запитване."};
 const {error}=await access.context.client.rpc("admin_rental_request_reply",{p_action:"save",p_id:id,
  p_data:{start:get("start"),end:get("end"),email:get("email"),phone:get("phone"),subject:get("subject"),message:get("message"),language:get("language")}});
 if(error)return {status:"error",message:"Черновата не е запазена. Проверете периода и данните."};
 revalidatePath("/admin/workspace/rental-requests");
 return {status:"saved",message:"Черновата е запазена."};
}
