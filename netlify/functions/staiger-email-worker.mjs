export default async function handler() {
 const origin=process.env.NEXT_PUBLIC_SITE_URL||process.env.URL,secret=process.env.STAIGER_EMAIL_WORKER_SECRET;
 if(!origin||!origin.startsWith("https://")||!secret)return new Response("Not configured",{status:503});
 try{
  const response=await fetch(new URL("/api/internal/email-worker",origin),{
   method:"POST",headers:{Authorization:"Bearer "+secret},signal:AbortSignal.timeout(20000)
  });
  return new Response(response.ok?"Queue processed":"Queue processing failed",{status:response.ok?200:503});
 }catch{return new Response("Queue unavailable",{status:503});}
}
export const config={schedule:"* * * * *"};
