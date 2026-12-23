import {NextResponse} from "next/server";
import {requireRequestAccess} from "@/lib/admin/access";
export async function GET(){
 const headers={"Cache-Control":"private, no-store"};
 const staff=await requireRequestAccess("customers:manage");
 if(!staff.ok)return NextResponse.json({count:null},{status:staff.status,headers});
 const {data,error}=await staff.context.client.rpc("admin_rental_requests",{p_action:"summary",p_id:null,p_data:{}});
 const count=(data as {count?:unknown}|null)?.count;
 if(error||typeof count!=="number"||!Number.isSafeInteger(count)||count<0)return NextResponse.json({count:null},{status:503,headers});
 return NextResponse.json({count},{headers});
}
