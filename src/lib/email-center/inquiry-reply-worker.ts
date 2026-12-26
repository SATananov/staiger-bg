import "server-only";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
type Job={id:string;lease:string;recipient:string;subject:string;body:string};
const valid=(s:string)=>s.length<=254&&/^[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[^\s@<>(),;:]+$/.test(s);
export async function processInquiryReplies(){
 const key=process.env.RESEND_API_KEY,from=process.env.STAIGER_EMAIL_FROM?.trim();
 if(!key||!from)throw new Error("email_not_configured");
 const db=createSupabaseServiceClient();
 const claim=await db.rpc("inquiry_reply_claim");
 if(claim.error||!Array.isArray(claim.data))throw new Error("reply_queue_unavailable");
 const results=await Promise.all((claim.data as Job[]).map(async job=>{
  let provider:string|null=null,error:string|null=null,retry=false;
  try{
   if(!valid(from)||!valid(job.recipient)||/[\r\n]/.test(job.subject))throw new Error("invalid_address");
   const res=await fetch("https://api.resend.com/emails",{method:"POST",
    headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"staiger-reply/"+job.id},
    body:JSON.stringify({from:"STAIGER BG <"+from+">",to:[job.recipient],reply_to:"office@steiger-bg.com",subject:job.subject,text:job.body}),
    signal:AbortSignal.timeout(12000)});
   if(res.ok){const data=await res.json() as {id?:string};if(data.id)provider=data.id;else{error="missing_provider_id";retry=true;}}
   else{error="resend_"+res.status;retry=res.status===429||res.status>=500||res.status===409;}
  }catch{error="network_or_validation_error";retry=valid(from)&&valid(job.recipient);}
  const finish=await db.rpc("inquiry_reply_finish",{p_id:job.id,p_lease:job.lease,p_provider:provider,p_error:error,p_retry:retry});
  return !finish.error&&finish.data===true;
 }));
 if(results.some(ok=>!ok))throw new Error("reply_recording_failed");
 return results.length;
}
