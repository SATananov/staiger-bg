import {createHmac} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import {getSiteOrigin} from "@/lib/supabase/config";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {parseServiceRequest} from "@/lib/service-requests/model";

import {verifyPublicSubmission,turnstileFailure} from "@/lib/turnstile/server";
export const runtime="nodejs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request:NextRequest){
 const reply=(status:number,body:object)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
 try{
  if(request.headers.get("origin")!==getSiteOrigin())return reply(403,{error:"origin"});
  if(request.headers.get("content-type")?.split(";")[0]!=="application/json")return reply(415,{error:"invalid"});
  if(!request.body)return reply(400,{error:"invalid"});
  const reader=request.body.getReader(), chunks:Uint8Array[]=[];
  let size=0;
  try{
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>12000){await reader.cancel();return reply(413,{error:"invalid"});}
    chunks.push(value);
   }
  }finally{reader.releaseLock();}
  let body:Record<string,unknown>;
  try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return reply(400,{error:"invalid"});}
  if(!body||typeof body!=="object"||typeof body.submission!=="string"||!uuid.test(body.submission)||body.consent!==true||body.website)
   return reply(400,{error:"invalid"});
  const verification=await verifyPublicSubmission(request,body.turnstileToken,"service");
  if(verification!=="valid"){const f=turnstileFailure(verification);return reply(f.status,{error:f.error});}
  const payload=parseServiceRequest(body.payload);
  if(!payload)return reply(400,{error:"invalid"});
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!secret)return reply(503,{error:"unavailable"});
  // Netlify supplies the client IP header. A global DB limit also covers missing headers.
  const ip=process.env.NETLIFY?request.headers.get("x-nf-client-connection-ip"):"local";
  const bucket=createHmac("sha256",secret).update(ip||"unknown").digest("hex");
  const {data,error}=await createSupabaseServiceClient().rpc("submit_service_request",{
   p_submission:body.submission,p_payload:payload,p_bucket:bucket
  });
  if(error?.code==="P0001")return reply(429,{error:"rate"});
  if(error||typeof data!=="string")return reply(503,{error:"unavailable"});
  return reply(201,{reference:data});
 }catch{return reply(503,{error:"unavailable"});}
}
