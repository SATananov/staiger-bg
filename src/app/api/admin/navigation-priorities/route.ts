import {getStaffAccess} from "@/lib/admin/access";
import {photoOffice} from "@/lib/admin/photo-intake-storage";
import {hasPermission} from "@/lib/admin/permissions";
import {NextResponse} from "next/server";

export const dynamic="force-dynamic";
export async function GET(){
 const access=await getStaffAccess();
 const headers={"Cache-Control":"private, no-store"};
 if(!access.ok || access.context.aal!=="aal2" || access.context.photoOnly ||
    !hasPermission(access.context.roles,"customers:manage")){
  return NextResponse.json({items:[],available:false},{status:403,headers});
 }
 const {client}=access.context;
 const photoReview=await photoOffice(access.context).catch(()=>false);
 const definitions=[
  {href:"/admin/workspace/rental-requests",label:"Заявки за наем",check:"staff_v7_rental_check",key:"rentals.requests.read",rpc:"admin_rental_requests"},
  {href:"/admin/workspace/services/requests",label:"Сервизни заявки",check:"staff_v9_service_check",key:"service.requests.read",rpc:"admin_service_requests"}
 ];
 const results:({item?:{href:string;label:string;count:number};failed?:boolean})[]=await Promise.all(definitions.map(async d=>{
  try{
   const permission=await client.rpc(d.check,{p_key:d.key});
   if(permission.error)return {failed:true};
   if(permission.data!==true)return {};
   const summary=await client.rpc(d.rpc,{p_action:"summary",p_id:null,p_data:{}});
   const data=summary.data as {count?:unknown}|null;
   const count=Number(data?.count);
   if(summary.error || !data || data.count==null || !Number.isSafeInteger(count) || count<0)return {failed:true};
   return {item:{href:d.href,label:d.label,count}};
  }catch{return {failed:true};}
 }));
 return NextResponse.json({
  items:[...results.flatMap(r=>r.item&&r.item.count>0?[r.item]:[]),
   ...(photoReview?[{href:"/admin/workspace/photo-intake",label:"Преглед на предложения",count:null}]:[])],
  available:!results.some(r=>r.failed)
 },{headers});
}
