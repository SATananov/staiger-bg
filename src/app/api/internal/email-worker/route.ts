import {processInquiryReplies} from "@/lib/email-center/inquiry-reply-worker";
import {timingSafeEqual} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {renderEmail,type EmailJob} from "@/lib/email-center/render";
export const runtime="nodejs";
export const maxDuration=60;
function authorized(header:string|null,secret:string|undefined){
 if(!secret||secret.length<32||!header)return false;
 const a=Buffer.from(header),b=Buffer.from("Bearer "+secret);
 return a.length===b.length&&timingSafeEqual(a,b);
}
export async function POST(request:NextRequest){
 const respond=(status:number,data:object)=>NextResponse.json(data,{status,headers:{"Cache-Control":"no-store"}});
 if(!authorized(request.headers.get("authorization"),process.env.STAIGER_EMAIL_WORKER_SECRET))return respond(401,{error:"unauthorized"});
 const key=process.env.RESEND_API_KEY,from=process.env.STAIGER_EMAIL_FROM;
 if(!key||!from)return respond(503,{error:"email_not_configured"});
 try{
  const db=createSupabaseServiceClient();
  const claim=await db.rpc("email_center_claim");
  if(claim.error||!Array.isArray(claim.data))return respond(503,{error:"queue_unavailable"});
  const results=await Promise.all((claim.data as EmailJob[]).map(async job=>{
   let provider:string|null=null,error:string|null=null,retry=false;
   try{
    const body=renderEmail(job,from.trim());
    const res=await fetch("https://api.resend.com/emails",{method:"POST",
     headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"staiger-outbox/"+job.id},
     body:JSON.stringify(body),signal:AbortSignal.timeout(12000)});
    if(res.ok){const data=await res.json() as {id?:string};if(data.id)provider=data.id;else{error="missing_provider_id";retry=true;}}
    else{error="resend_"+res.status;retry=res.status===429||res.status>=500||res.status===409;}
   }catch{error="network_or_render_error";retry=true;}
   const finish=await db.rpc("email_center_finish",{p_id:job.id,p_lease:job.lease,p_provider:provider,p_error:error,p_retry:retry});
   return !finish.error&&finish.data===true;
  }));
  const replies=await processInquiryReplies();
  return respond(results.every(Boolean)?200:503,{claimed:results.length,recorded:results.filter(Boolean).length,replies});
 }catch{return respond(503,{error:"worker_unavailable"});}
}

