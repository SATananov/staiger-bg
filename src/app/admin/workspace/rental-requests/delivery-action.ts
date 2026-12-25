"use server";
import {getStaffAccess} from "@/lib/admin/access";
import {listingUuid} from "@/lib/rental-requests/model";
import {revalidatePath} from "next/cache";

export type Delivery = {id:string;channel:string;confirmed_at:string;confirmed_by:string;snapshot:{subject:string;message:string;start:string;end:string;email:string;phone:string;language:string}};
export async function rentalDelivery(action:"read"|"confirm"|"delete-draft",id:string,data:Record<string,string>={}){
 const access=await getStaffAccess("customers:manage");
 if(!access.ok||!listingUuid.test(id)||!["read","confirm","delete-draft"].includes(action))return {ok:false,rows:[] as Delivery[]};
 const {data:result,error}=await access.context.client.rpc("admin_rental_reply_delivery",{p_action:action,p_id:id,p_data:data});
 if(error)return {ok:false,rows:[] as Delivery[]};
 if(action!=="read")revalidatePath("/admin/workspace/rental-requests");
 return {ok:true,rows:action==="read"&&Array.isArray(result)?result as Delivery[]:[] as Delivery[]};
}
