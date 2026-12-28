"use server";
import {createHash,randomBytes} from "node:crypto";
import {getStaffAccess} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {getSiteOrigin} from "@/lib/supabase/config";
import {invitationState,type InvitationRow} from "@/lib/admin/staff-workspace";
import type {StaffRole} from "@/lib/admin/permissions";
import {revalidatePath} from "next/cache";

type LinkResult={url?:string;error?:string};
const roles=new Set<StaffRole>(["owner","admin","editor","clerk","employee"]);
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function storeLink(id:string,hash?:string,type?:"invite"|"recovery"):Promise<LinkResult>{
 const token=randomBytes(32).toString("hex");
 const digest=createHash("sha256").update(token).digest("hex");
 const admin=createSupabaseServiceClient();
 const {error,data}=await admin.rpc("staff_invitation_store_link",{
  p_id:id,p_digest:digest,p_auth_hash:hash??null,p_auth_type:type??null
 });
 if(error||data!==true)return {error:"Линкът за поканата не беше записан. Проверете миграцията."};
 const url=new URL(type?"/admin/staff-invitation/confirm":"/admin/staff-invitation/accept",getSiteOrigin());
 url.searchParams.set("code",token);
 return {url:url.toString()};
}

async function issueAuthLink(email:string,id:string):Promise<LinkResult>{
 try{
  const admin=createSupabaseServiceClient();
  const {data,error}=await admin.auth.admin.generateLink({type:"invite",email});
  if(!error&&data?.properties?.hashed_token&&data.user?.email?.toLowerCase()===email)
   return await storeLink(id,data.properties.hashed_token,"invite");
  if(error?.code!=="email_exists"&&error?.code!=="user_already_exists")
   return {error:"Supabase не създаде поканата. Проверете конфигурацията и опитайте по-късно."};
  const {data:kind,error:kindError}=await admin.rpc("staff_invitation_identity_kind",{p_email:email});
  if(kindError)return {error:"Приложете миграцията за поканите в Supabase."};
  if(kind==="confirmed_without_password"){
   const recovery=await admin.auth.admin.generateLink({type:"recovery",email});
   if(recovery.error||!recovery.data?.properties?.hashed_token||recovery.data.user?.email?.toLowerCase()!==email)
    return {error:"Линкът за задаване на парола не беше създаден."};
   return await storeLink(id,recovery.data.properties.hashed_token,"recovery");
  }
  if(kind==="confirmed_with_password"){
   return await storeLink(id);
  }
  return {error:"Профилът не може да бъде определен. Проверете адреса в Supabase."};
 }catch{return {error:"Генерирането временно е недостъпно."};}
}

export async function createInvitationLink(form:FormData):Promise<LinkResult>{
 const access=await getStaffAccess("staff:manage");
 if(!access.ok||access.context.aal!=="aal2"||!access.context.roles.includes("owner"))
  return {error:"Необходим е собственик с потвърдена двустепенна защита."};
 const {data:inviteAllowed,error:inviteCheckError}=await access.context.client.rpc("staff_v22_staff_check",{p_key:"staff.invite"});
 if(inviteCheckError||inviteAllowed!==true)return {error:"Invitation access denied."};
 const email=String(form.get("email")??"").trim().toLowerCase();
 const role=String(form.get("role")??"") as StaffRole;
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!roles.has(role))
  return {error:"Проверете имейла и ролята."};
 const {data:id,error}=await access.context.client.rpc("phase06_request_staff_invitation",{p_email:email,p_role:role});
 if(error||typeof id!=="string")return {error:"Поканата не е създадена. Проверете за друга активна покана."};
 const link=await issueAuthLink(email,id);
 if(!link.url){
  await access.context.client.rpc("phase06_cancel_staff_invitation",{p_invitation_id:id});
  revalidatePath("/admin/staff");
  return link;
 }
 const marked=await access.context.client.rpc("phase06_mark_staff_invitation_sent",{p_invitation_id:id});
 revalidatePath("/admin/staff");
 if(marked.error)return {error:"Поканата не беше потвърдена. Проверете състоянието ѝ."};
 return link;
}

export async function generateInvitationLink(id:string):Promise<LinkResult>{
 const access=await getStaffAccess("staff:manage");
 if(!access.ok||access.context.aal!=="aal2"||!access.context.roles.includes("owner"))
  return {error:"Нямате право за това действие."};
 const {data:inviteAllowed,error:inviteCheckError}=await access.context.client.rpc("staff_v22_staff_check",{p_key:"staff.invite"});
 if(inviteCheckError||inviteAllowed!==true)return {error:"Invitation access denied."};
 if(!uuid.test(id))return {error:"Невалидна покана."};
 const {data,error}=await access.context.client.rpc("admin_v31_invitation_list");
 if(error||!Array.isArray(data))return {error:"Поканите са недостъпни."};
 const invite=(data as InvitationRow[]).find(row=>row.invitation_id===id);
 if(!invite||invitationState(invite)!=="sent")return {error:"Поканата вече не е активна. Създайте нова."};
 return issueAuthLink(invite.email.toLowerCase(),id);
}
