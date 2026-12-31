import {createHmac} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import {getSiteOrigin} from "@/lib/supabase/config";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {listingUuid} from "@/lib/rental-requests/model";
import {parseBusinessPayload} from "@/lib/email-center/business-enquiry";
import {verifyPublicSubmission,turnstileFailure} from "@/lib/turnstile/server";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 const reply=(status:number,body:object)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
 try{
  if(request.headers.get("origin")!==getSiteOrigin())return reply(403,{error:"origin"});
  if(request.headers.get("content-type")?.split(";")[0]!=="application/json"||!request.body)return reply(400,{error:"invalid"});
  const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>12000){await reader.cancel();return reply(413,{error:"invalid"});}chunks.push(value);}}
  finally{reader.releaseLock();}
  let body:Record<string,unknown>;
  try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return reply(400,{error:"invalid"});}
  if(!body||typeof body!=="object"||typeof body.submission!=="string"||!listingUuid.test(body.submission)||
   (body.kind!=="sales"&&body.kind!=="transport")||body.consent!==true||body.website)return reply(400,{error:"invalid"});
  const listing=typeof body.listing==="string"?body.listing:"";
  if((body.kind==="sales"&&!listingUuid.test(listing))||(body.kind==="transport"&&listing))return reply(400,{error:"invalid"});
  const verification=await verifyPublicSubmission(request,body.turnstileToken,body.kind);
  if(verification!=="valid"){const f=turnstileFailure(verification);return reply(f.status,{error:f.error});}
  const payload=parseBusinessPayload(body.payload,body.kind);
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!payload||!secret)return reply(400,{error:"invalid"});
  const ip=process.env.NETLIFY?request.headers.get("x-nf-client-connection-ip"):"local";
  const bucket=createHmac("sha256",secret).update(ip||"unknown").digest("hex");
  const {data,error}=await createSupabaseServiceClient().rpc("submit_business_enquiry",{
   p_submission:body.submission,p_kind:body.kind,p_listing:listing||null,p_payload:payload,p_bucket:bucket});
  if(error?.code==="P0001")return reply(429,{error:"rate"});
  if(error||typeof data!=="string")return reply(503,{error:"unavailable"});
  return reply(201,{reference:data});
 }catch{return reply(503,{error:"unavailable"});}
}
