import { hasPermission, type AdminPermission, type StaffRole } from "./permissions.ts";
import { STAFF_ROLE_OPTIONS, staffRoleLabel } from "./staff-display.ts";

export type StaffRow = {user_id:string;email:string|null;display_name:string|null;roles:StaffRole[];disabled_at:string|null;is_system_admin:boolean;online:boolean};
export type StaffDetails = {user_id:string;full_name:string;job_title:string;work_phone:string;version:number};
export type InvitationRow = {invitation_id:string;email:string;requested_role:StaffRole;status:string;expires_at:string;created_at:string};
export type RoleOperation = "add"|"remove"|"replace";

export function eligibleRoles(roles: readonly StaffRole[], operation: RoleOperation): StaffRole[] {
  return STAFF_ROLE_OPTIONS.map(r=>r.value).filter(r=>operation==="add"?!roles.includes(r):operation==="remove"?roles.includes(r):roles.length!==1||roles[0]!==r);
}
export function resultingRoles(roles: readonly StaffRole[], operation: RoleOperation, role: StaffRole): StaffRole[] {
  if (operation==="replace") return [role];
  if (operation==="remove") return roles.filter(r=>r!==role);
  return [...new Set([...roles,role])];
}
export function invitationState(row: Pick<InvitationRow,"status"|"expires_at">, now=Date.now()) {
  if (row.status==="accepted") return "accepted";
  if (row.status==="cancelled") return "cancelled";
  if (row.status==="sent"||row.status==="preparing") {
    if (Date.parse(row.expires_at)<=now) return "expired";
    return row.status;
  }
  return "unknown";
}
export const INVITATION_LABELS:Record<ReturnType<typeof invitationState>,string> = {
  accepted:"Приета",cancelled:"Отменена",expired:"Изтекла",sent:"Очаква приемане",preparing:"Изпращането не е потвърдено",unknown:"Неизвестно"
};
export const ROLE_MATRIX: readonly { label:string; permission:AdminPermission }[] = [
  {label:"Преглед на каталога",permission:"admin:read"},
  {label:"Редактиране на съдържание",permission:"content:draft"},
  {label:"Публикуване",permission:"content:publish"},
  {label:"Управление на медии",permission:"media:manage"},
  {label:"Управление на служители и история",permission:"staff:manage"},
  {label:"Поверителни документи",permission:"documents:owner"},
  {label:"Преглед на деловодството",permission:"registry:read"},
  {label:"Вписване, възлагане и обработка",permission:"registry:write"},
  {label:"Управление на клиенти",permission:"customers:manage"},
  {label:"Личен профил, настройки и известия",permission:"presence:touch"},
];
export function matrixCell(role:StaffRole,permission:AdminPermission):string {
  if (!hasPermission([role],permission)) return "—";
  if (role==="employee"&&permission==="registry:read") return "Само възложени";
  return "Да";
}
export function staffName(row:StaffRow,details?:StaffDetails) {
  return (!row.is_system_admin && details?.full_name.trim()) || row.display_name || row.email || "Без име";
}
export function filterStaff(rows:readonly StaffRow[],details:ReadonlyMap<string,StaffDetails>,q:string,role:string,status:string) {
  const needle=q.trim().toLocaleLowerCase("bg");
  return rows.filter(row=>{
    // Protected identity has no business-role enumeration in this screen.
    if(role&& (row.is_system_admin||!row.roles.includes(role as StaffRole))) return false;
    if(status==="online"&&(!row.online||!!row.disabled_at)) return false;
    if(status==="active"&&(!!row.disabled_at||(!row.is_system_admin&&!row.roles.length))) return false;
    if(status==="suspended"&&!row.disabled_at) return false;
    if(status==="unassigned"&&(!!row.disabled_at||row.is_system_admin||row.roles.length)) return false;
    return !needle || [staffName(row,details.get(row.user_id)),row.email,details.get(row.user_id)?.job_title,
      row.is_system_admin?"Главен администратор":row.roles.map(staffRoleLabel).join(" ")].some(s=>s?.toLocaleLowerCase("bg").includes(needle));
  });
}
export function readPage(value:unknown):number {
  const n=typeof value==="string"&&/^\d+$/.test(value)?Number(value):1;
  return Number.isSafeInteger(n)&&n>=1?Math.min(n,10000):1;
}
