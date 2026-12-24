import {createHmac,timingSafeEqual} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 const secret=process.env.RESEND_WEBHOOK_SECRET;
 const id=request.headers.get("svix-id"),timestamp=request.headers.get("svix-timestamp"),signature=request.headers.get("svix-signature");
 if(!secret||!id||!timestamp||!signature||!/^\d+$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300)
  return new NextResponse(null,{status:401});
 const reader=request.body?.getReader();
 if(!reader)return new NextResponse(null,{status:400});
 const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
  if(size>65536){await reader.cancel();return new NextResponse(null,{status:413});}chunks.push(value);}}
 finally{reader.releaseLock();}
 const raw=Buffer.concat(chunks).toString("utf8");
 const key=Buffer.from(secret.replace(/^whsec_/,""),"base64");
 if(!key.length)return new NextResponse(null,{status:401});
 const expected=createHmac("sha256",key).update(id+"."+timestamp+"."+raw).digest();
 const valid=signature.split(" ").some(s=>{
  const [version,value]=s.split(",");if(version!=="v1"||!value)return false;
  const supplied=Buffer.from(value,"base64");return supplied.length===expected.length&&timingSafeEqual(supplied,expected);
 });
 if(!valid)return new NextResponse(null,{status:401});
 let event:{type?:string;data?:{email_id?:string}};
 try{event=JSON.parse(raw);}catch{return new NextResponse(null,{status:400});}
 const statuses:Record<string,string>={"email.delivered":"delivered","email.bounced":"bounced","email.complained":"complained","email.failed":"failed"};
 const status=statuses[event.type??""],provider=event.data?.email_id;
 if(!status||!provider)return new NextResponse(null,{status:200});
 try{
  const result=await createSupabaseServiceClient().rpc("email_center_event",{p_provider:provider,p_status:status});
  // A webhook may arrive before the worker records the provider ID. Ask Resend to retry.
  return new NextResponse(null,{status:result.error||!result.data?503:200});
 }catch{return new NextResponse(null,{status:503});}
}
