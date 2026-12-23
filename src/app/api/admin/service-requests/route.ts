import {NextResponse} from "next/server";
import {requireRequestAccess} from "@/lib/admin/access";

export async function GET(){
 const headers={"Cache-Control":"private, no-store"};
 const staff=await requireRequestAccess("customers:manage");
 if(!staff.ok)return NextResponse.json({count:null},{status:staff.status,headers});
 const {data,error}=await staff.context.client.rpc("admin_service_requests",{p_action:"summary",p_id:null,p_data:{}});
 const summary=data as {count?:unknown;recent?:unknown}|null;
 const count=summary?.count;
 if(error||typeof count!=="number"||!Number.isSafeInteger(count)||count<0)
  return NextResponse.json({count:null},{status:503,headers});
 const recent=Array.isArray(summary?.recent)?summary.recent.filter(x=>x&&typeof x.id==="string"&&
  /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x.id)&&Number.isSafeInteger(x.number))
  .map(x=>({id:x.id,number:x.number})):[];
 return NextResponse.json({count,recent},{headers});
}
