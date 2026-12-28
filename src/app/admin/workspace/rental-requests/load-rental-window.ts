"use server";
import {getStaffAccess} from "@/lib/admin/access";
import {listingUuid,rentalReference} from "@/lib/rental-requests/model";
import type {RentalReplyDraft} from "./reply";
import {rentalDelivery} from "./delivery-action";

export async function loadRentalWindow(id:string){
 const access=await getStaffAccess("customers:manage");
 if(!access.ok||!listingUuid.test(id))return {ok:false,draft:null,history:[]};
 const {data,error}=await access.context.client.rpc("admin_rental_request_reply",{p_action:"read",p_id:id,p_data:{}});
 const history=await rentalDelivery("read",id);
 return {ok:!error&&history.ok,draft:(data??null) as RentalReplyDraft|null,history:history.rows};
}


export async function loadRentalHost(id:string,reference:string){
 const access=await getStaffAccess("customers:manage");
 if(!access.ok)return null;
 const client=access.context.client;
 if(!listingUuid.test(id)){
  if(!/^RRQ-[0-9]+$/.test(reference))return null;
  for(let offset=0;offset<10000;offset+=100){
   const {data,error}=await client.rpc("admin_rental_requests",{p_action:"list",p_id:null,p_data:{status:"all",offset}});
   if(error||!Array.isArray(data))return null;
   const match=(data as {id:string;number:number}[]).find(r=>rentalReference(r.number)===reference);
   if(match){id=match.id;break;}
   if(data.length<100)return null;
  }
 }
 if(!listingUuid.test(id))return null;
 const {data,error}=await client.rpc("admin_rental_requests",{p_action:"read",p_id:id,p_data:{}});
 if(error||!data)return null;
 const [reply,manage]=await Promise.all([
  client.rpc("staff_v7_rental_check",{p_key:"rentals.requests.reply"}),
  client.rpc("staff_v7_rental_check",{p_key:"rentals.requests.manage"})
 ]);
 return {row:data as import("./request-row-windows").RequestRow,
  canReply:!reply.error&&reply.data===true,canManage:!manage.error&&manage.data===true};
}
