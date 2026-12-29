import {NextResponse,type NextRequest} from "next/server";
import {getStaffAccess} from "@/lib/admin/access";
import {photoOffice,photoReady,photoRead,photoUuid,type PhotoBatch} from "@/lib/admin/photo-intake-storage";
export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const a=await getStaffAccess(),id=req.nextUrl.searchParams.get("batch")??"";
 const headers={"Cache-Control":"private, no-store"};
 if(!a.ok||!photoUuid.test(id)||!await photoOffice(a.context)||!await photoReady())return NextResponse.json({error:"forbidden"},{status:403,headers});
 const batch=await photoRead<PhotoBatch>("queue/"+id+".json");
 if(!batch)return NextResponse.json({error:"not_found"},{status:404,headers});
 return NextResponse.json({files:Array.from({length:Math.min(10,batch.count??0)},(_,i)=>({slot:i+1,name:"Снимка "+(i+1)}))},{headers});
}
