"use server";
import {getStaffAccess} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {getSiteOrigin} from "@/lib/supabase/config";
import {invitationState,type InvitationRow} from "@/lib/admin/staff-workspace";
import type {StaffRole} from "@/lib/admin/permissions";
import {revalidatePath} from "next/cache";

type LinkResult={url?:string;error?:string};
const roles=new Set<StaffRole>(["owner","admin","editor","clerk","employee"]);
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

async function issueAuthLink(email:string):Promise<LinkResult>{
 try{
  const origin=getSiteOrigin();
  const admin=createSupabaseServiceClient();
  const {data,error}=await admin.auth.admin.generateLink({
   type:"invite",email,options:{redirectTo:new URL("/admin/activate",origin).toString()}
  });
  const hash=data?.properties?.hashed_token;
  if(error||!hash||data.user?.email?.toLowerCase()!==email.toLowerCase())
   return {error:"Supabase не създаде линк. Ако адресът вече има потвърден профил, получателят може да влезе с него и да отвори /admin/activate."};
  const url=new URL("/auth/confirm",origin);
  url.searchParams.set("token_hash",hash);
  url.searchParams.set("type","invite");
  url.searchParams.set("next","/admin/activate");
  return {url:url.toString()};
 }catch{return {error:"Генерирането временно е недостъпно."};}
}

export async function createInvitationLink(form:FormData):Promise<LinkResult>{
 const access=await getStaffAccess("staff:manage");
 if(!access.ok||access.context.aal!=="aal2"||!access.context.roles.includes("owner"))
  return {error:"Необходим е собственик с потвърдена двустепенна защита."};
 const email=String(form.get("email")??"").trim().toLowerCase();
 const role=String(form.get("role")??"") as StaffRole;
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!roles.has(role))
  return {error:"Проверете имейла и ролята."};
 const {data:id,error}=await access.context.client.rpc("phase06_request_staff_invitation",{p_email:email,p_role:role});
 if(error||typeof id!=="string")return {error:"Поканата не е създадена. Проверете за друга активна покана или профил."};
 const link=await issueAuthLink(email);
 if(!link.url){
  const cancelled=await access.context.client.rpc("phase06_cancel_staff_invitation",{p_invitation_id:id});
  revalidatePath("/admin/staff");
  return {error:(link.error??"Неуспешен линк.")+(cancelled.error?" Проверете състоянието на поканата.":"")};
 }
 const marked=await access.context.client.rpc("phase06_mark_staff_invitation_sent",{p_invitation_id:id});
 revalidatePath("/admin/staff");
 if(marked.error)return {error:"Линкът не е предоставен. Проверете поканата в списъка."};
 return link;
}

export async function generateInvitationLink(id:string):Promise<LinkResult>{
 const access=await getStaffAccess("staff:manage");
 if(!access.ok||access.context.aal!=="aal2"||!access.context.roles.includes("owner"))
  return {error:"Нямате право за това действие."};
 if(!uuid.test(id))return {error:"Невалидна покана."};
 const {data,error}=await access.context.client.rpc("admin_v31_invitation_list");
 if(error||!Array.isArray(data))return {error:"Поканите са недостъпни."};
 const invite=(data as InvitationRow[]).find(row=>row.invitation_id===id);
 if(!invite||invitationState(invite)!=="sent")return {error:"Поканата вече не е активна. Създайте нова."};
 return issueAuthLink(invite.email);
}
