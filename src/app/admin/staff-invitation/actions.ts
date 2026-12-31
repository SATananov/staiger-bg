"use server";
import {createHash} from "node:crypto";
import {redirect} from "next/navigation";
import {createSupabaseServerClient} from "@/lib/supabase/server";
import {createSupabaseServiceClient} from "@/lib/supabase/service";

const digestCode=(code:string)=>createHash("sha256").update(code).digest("hex");

export async function confirmStaffInvitation(form:FormData):Promise<void>{
 const code=String(form.get("code")??"");
 if(!/^[a-f0-9]{64}$/.test(code))redirect("/admin/login?invalid=1");
 const admin=createSupabaseServiceClient();
 const {data,error}=await admin.rpc("staff_invitation_claim_auth_link",{p_digest:digestCode(code)});
 const row=Array.isArray(data)?data[0]:null;
 if(error||!row?.token_hash||!["invite","recovery"].includes(row.verification_type))
  redirect("/admin/login?invalid=1");
 const client=await createSupabaseServerClient();
 const {error:verifyError}=await client.auth.verifyOtp({
  token_hash:row.token_hash,type:row.verification_type as "invite"|"recovery"
 });
 if(verifyError)redirect("/admin/login?invalid=1");
 const {error:activationError}=await client.rpc("phase06_activate_staff_invitation");
 if(activationError)redirect("/admin/denied?invite=1");
 redirect("/admin/password/update?setup=1");
}

export async function acceptStaffInvitation(form:FormData):Promise<void>{
 const code=String(form.get("code")??"");
 const email=String(form.get("email")??"").trim();
 const password=String(form.get("password")??"");
 if(!/^[a-f0-9]{64}$/.test(code))redirect("/admin/login?invalid=1");
 const retry="/admin/staff-invitation/accept?code="+encodeURIComponent(code)+"&error=1";
 if(email.length>254||!email.includes("@")||!password||password.length>1024)redirect(retry);
 const client=await createSupabaseServerClient();
 const {error:loginError}=await client.auth.signInWithPassword({email,password});
 if(loginError)redirect(retry);
 const {error}=await client.rpc("staff_invitation_accept_link",{p_digest:digestCode(code)});
 if(error){
  await client.auth.signOut({scope:"local"});
  redirect(retry);
 }
 redirect("/admin");
}
