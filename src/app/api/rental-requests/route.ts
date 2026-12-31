import {createHmac} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import {getSiteOrigin} from "@/lib/supabase/config";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {parseRentalRequest,listingUuid} from "@/lib/rental-requests/model";
import {verifyPublicSubmission,turnstileFailure} from "@/lib/turnstile/server";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 const reply=(status:number,error:string)=>NextResponse.json({error},{status,headers:{"Cache-Control":"no-store"}});
 try{
  if(request.headers.get("origin")!==getSiteOrigin())return reply(403,"origin");
  if(request.headers.get("content-type")?.split(";")[0]!=="application/json"||!request.body)return reply(400,"invalid");
  const reader=request.body.getReader(), chunks:Uint8Array[]=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>12000){await reader.cancel();return reply(413,"invalid");}chunks.push(value);}}
  finally{reader.releaseLock();}
  let body:Record<string,unknown>;
  try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return reply(400,"invalid");}
  if(!body||typeof body!=="object"||typeof body.submission!=="string"||!listingUuid.test(body.submission)||body.consent!==true||body.website)return reply(400,"invalid");
  const verification=await verifyPublicSubmission(request,body.turnstileToken,"rental");
  if(verification!=="valid"){const f=turnstileFailure(verification);return reply(f.status,f.error);}
  const payload=parseRentalRequest(body.payload),secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!payload)return reply(400,"invalid");
  if(!secret)return reply(503,"unavailable");
  const ip=process.env.NETLIFY?request.headers.get("x-nf-client-connection-ip"):"local";
  const bucket=createHmac("sha256",secret).update(ip||"unknown").digest("hex");
  const {data,error}=await createSupabaseServiceClient().rpc("submit_rental_request",{p_submission:body.submission,p_payload:payload,p_bucket:bucket});
  if(error?.code==="P0001")return reply(429,"rate");
  if(error||typeof data!=="string")return reply(503,"unavailable");
  return NextResponse.json({reference:data},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return reply(503,"unavailable");}
}
