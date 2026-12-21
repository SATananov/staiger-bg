"use server";
import {getStaffAccess} from "@/lib/admin/access";
import {createSupabaseServiceClient} from "@/lib/supabase/service";
import {getSiteOrigin} from "@/lib/supabase/config";
import {invitationState,type InvitationRow} from "@/lib/admin/staff-workspace";

export async function generateInvitationLink(id:string):Promise<{url?:string;error?:string}> {
 const access=await getStaffAccess("staff:manage");
 if(!access.ok||access.context.aal!=="aal2"||!access.context.roles.includes("owner"))
  return {error:"Нямате право за това действие."};
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
  return {error:"Невалидна покана."};
 const {data,error}=await access.context.client.rpc("admin_v31_invitation_list");
 if(error||!Array.isArray(data))return {error:"Поканите са недостъпни."};
 const invite=(data as InvitationRow[]).find(row=>row.invitation_id===id);
 if(!invite||invitationState(invite)!=="sent")return {error:"Поканата вече не е активна."};
 try {
  const origin=getSiteOrigin();
  const admin=createSupabaseServiceClient();
  const {data:link,error:linkError}=await admin.auth.admin.generateLink({
   type:"invite",email:invite.email,options:{redirectTo:new URL("/admin/activate",origin).toString()}
  });
  const hash=link?.properties?.hashed_token;
  if(linkError||!hash||link.user?.email?.toLowerCase()!==invite.email.toLowerCase())
   return {error:"Неуспешно генериране. Проверете състоянието на Auth профила."};
  const url=new URL("/auth/confirm",origin);
  url.searchParams.set("token_hash",hash);
  url.searchParams.set("type","invite");
  url.searchParams.set("next","/admin/activate");
  return {url:url.toString()};
 }catch{return {error:"Генерирането временно е недостъпно."};}
}
