"use server";

import { redirect } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { normalizeStaffRoles, type StaffRole } from "@/lib/admin/permissions";
import { eligibleRoles, type RoleOperation } from "@/lib/admin/staff-workspace";

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function result(code:string,role?:StaffRole,tab="staff"):never {
  const query=new URLSearchParams({tab,change:code,update:String(Date.now())});
  if(role)query.set("roleChanged",role);
  redirect("/admin/staff?"+query.toString());
}
function dossierResult(form:FormData,target:string,code:string,role?:StaffRole):never {
  if(form.get("returnToDossier")==="true"&&UUID.test(target))
    redirect(`/admin/staff/${target}?tab=rights&result=${code}`);
  return result(code,role);
}
function expected(form:FormData):{roles:StaffRole[];disabled:boolean}|null {
  const disabled=form.get("expectedDisabled");
  if(disabled!=="true"&&disabled!=="false")return null;
  try {
    const raw:unknown=JSON.parse(String(form.get("expectedRoles")??""));
    const roles=normalizeStaffRoles(raw);
    if(!Array.isArray(raw)||raw.length!==roles.length||roles.length>5)return null;
    return {roles,disabled:disabled==="true"};
  } catch{return null;}
}
function errorCode(code:string|undefined) {
  return code==="40001"?"conflict":code==="23514"?"last_owner":code==="42501"?"protected":"error";
}
export async function changeRole(form:FormData):Promise<void> {
  const staff=await requireStaffPage("staff:manage");
  const userId=String(form.get("userId")??"");
  const operation=String(form.get("operation")??"") as RoleOperation;
  const role=String(form.get("role")??"") as StaffRole;
  const before=expected(form);
  if(!UUID.test(userId)||!before||!["add","remove","replace"].includes(operation)||!eligibleRoles(before.roles,operation).includes(role))result("invalid");
  const {error}=await staff.client.rpc("admin_v31_change_roles",{
    p_user_id:userId,p_operation:operation,p_role:role,p_expected_roles:before.roles,p_expected_disabled:before.disabled
  });
  if(error)dossierResult(form,userId,errorCode(error.code));
  dossierResult(form,userId,operation==="add"?"granted":operation==="remove"?"revoked":"replaced",role);
}
export async function changeSuspension(form:FormData):Promise<void> {
  const staff=await requireStaffPage("staff:manage");
  const userId=String(form.get("userId")??"");
  const before=expected(form);
  const target=form.get("suspended");
  if(!UUID.test(userId)||!before||(target!=="true"&&target!=="false")||(target==="true")===before.disabled)result("invalid");
  const {error}=await staff.client.rpc("admin_v31_set_suspended",{
    p_user_id:userId,p_suspended:target==="true",p_expected_disabled:before.disabled,p_expected_roles:before.roles
  });
  if(error)dossierResult(form,userId,errorCode(error.code));
  dossierResult(form,userId,target==="true"?"suspended":"restored");
}
export async function saveStaffDetails(form:FormData):Promise<void> {
  const isSelf=form.get("self")==="true";
  const staff=await requireStaffPage(isSelf?"presence:touch":"staff:manage");
  const target=isSelf?staff.userId:String(form.get("userId")??"");
  const fullName=String(form.get("fullName")??"").trim();
  const jobTitle=String(form.get("jobTitle")??"").trim();
  const workPhone=String(form.get("workPhone")??"").trim();
  const versionText=String(form.get("version")??"");
  const version=Number(versionText);
  const valid=UUID.test(target)&&fullName.length<=140&&jobTitle.length<=120&&workPhone.length<=40&&/^\d+$/.test(versionText)&&Number.isSafeInteger(version)&&version>=0&&version<2147483647;
  const finish=(code:string):never=>{
    if(isSelf)redirect("/admin/profile?result="+code);
    if(form.get("returnToDossier")==="true"&&UUID.test(target))redirect(`/admin/staff/${target}?tab=overview&result=${code}`);
    return result(code);
  };
  if(!valid)finish("invalid");
  const {error}=await staff.client.rpc("admin_v31_update_profile",{
    p_user_id:target,p_full_name:fullName,p_job_title:jobTitle,p_work_phone:workPhone,p_expected_version:version
  });
  if(error)finish(errorCode(error.code));
  finish("details_saved");
}
