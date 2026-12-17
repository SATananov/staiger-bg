import {normalizeStaffRoles,hasPermission,type StaffRole,type AdminPermission} from "./permissions.ts";
import type {StaffRow,StaffDetails} from "./staff-workspace.ts";
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type Dossier = {row:StaffRow;restricted:boolean;details:StaffDetails|null;avatar:string|null;avatarVersion:number;createdAt:string|null;lastSignInAt:string|null;emailConfirmed:boolean;verifiedMfa:boolean};
const stringOrNull=(value:unknown)=>typeof value==="string"?value:null;
export function parseDossier(value:unknown,target:string):Dossier|null {
  if(!value||typeof value!=="object")return null;
  const v=value as Record<string,unknown>;
  if(v.userId!==target||typeof v.systemAdmin!=="boolean"||typeof v.restricted!=="boolean"||typeof v.online!=="boolean"||!Array.isArray(v.roles))return null;
  const row:StaffRow={user_id:target,email:stringOrNull(v.email),display_name:stringOrNull(v.displayName),
    roles:v.systemAdmin?[]:normalizeStaffRoles(v.roles),disabled_at:stringOrNull(v.disabledAt),is_system_admin:v.systemAdmin,online:v.online};
  if(!v.systemAdmin&&row.roles.length!==v.roles.length)return null;
  if(v.restricted)return {row,restricted:true,details:null,avatar:null,avatarVersion:0,createdAt:null,lastSignInAt:null,emailConfirmed:false,verifiedMfa:false};
  if(typeof v.fullName!=="string"||typeof v.jobTitle!=="string"||typeof v.workPhone!=="string"||typeof v.profileVersion!=="number"||typeof v.avatarVersion!=="number"||!Number.isSafeInteger(v.profileVersion)||!Number.isSafeInteger(v.avatarVersion)||v.profileVersion<0||v.avatarVersion<0||typeof v.emailConfirmed!=="boolean"||typeof v.verifiedMfa!=="boolean")return null;
  const avatar=typeof v.avatarBase64==="string"&&v.avatarBase64.length<=120000&&v.avatarBase64.length%4===0&&/^[A-Za-z0-9+/]+={0,2}$/.test(v.avatarBase64)?v.avatarBase64:null;
  return {row,restricted:false,details:{user_id:target,full_name:v.fullName,job_title:v.jobTitle,work_phone:v.workPhone,version:v.profileVersion},avatar,avatarVersion:v.avatarVersion,createdAt:stringOrNull(v.createdAt),lastSignInAt:stringOrNull(v.lastSignInAt),emailConfirmed:v.emailConfirmed,verifiedMfa:v.verifiedMfa};
}
export function effectivePermission(roles:StaffRole[],permission:AdminPermission,disabled:boolean):string {
  if(disabled||!hasPermission(roles,permission))return "Не";
  if(permission==="registry:read"&&!hasPermission(roles,"registry:write"))return "Само възложени";
  return "Да";
}
export type CompanySettings={companyName:string;address:string;email:string;phone:string;website:string;version:number};
export function parseCompany(value:unknown):CompanySettings|null {
  if(!value||typeof value!=="object")return null;
  const v=value as Record<string,unknown>;
  if(typeof v.companyName!=="string"||typeof v.address!=="string"||typeof v.email!=="string"||typeof v.phone!=="string"||typeof v.website!=="string"||typeof v.version!=="number"||!Number.isSafeInteger(v.version)||v.version<0)return null;
  return {companyName:v.companyName,address:v.address,email:v.email,phone:v.phone,website:v.website,version:v.version};
}
