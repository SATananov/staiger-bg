import type {Locale} from "../../config/locales.ts";
export type AdminPreferences = {density:"comfortable"|"compact";pageSize:10|15|25|50;reminders:boolean;dateFormat:"medium"|"short"};
export const DEFAULT_PREFERENCES:AdminPreferences={density:"comfortable",pageSize:15,reminders:true,dateFormat:"medium"};
export const PREFERENCES_COOKIE="staiger-admin-preferences";
export function parsePreferences(value:unknown):AdminPreferences {
  if(!value||typeof value!=="object")return {...DEFAULT_PREFERENCES};
  const v=value as Record<string,unknown>;
  return {density:v.density==="compact"?"compact":"comfortable",
    pageSize:v.pageSize===10||v.pageSize===15||v.pageSize===25||v.pageSize===50?v.pageSize:15,
    reminders:typeof v.reminders==="boolean"?v.reminders:true,dateFormat:v.dateFormat==="short"?"short":"medium"};
}
export function readPreferencesCookie(raw:string|undefined):AdminPreferences {
  try{return parsePreferences(JSON.parse(raw??"null"));}catch{return {...DEFAULT_PREFERENCES};}
}
export function formatAdminDate(value:string|null|undefined,preferences:AdminPreferences,locale:Locale="bg"):string {
  if(!value||!Number.isFinite(Date.parse(value)))return ({bg:"Няма данни",en:"No data",el:"Χωρίς δεδομένα",sr:"Nema podataka"})[locale];
  return new Intl.DateTimeFormat(({bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"})[locale],{timeZone:"Europe/Sofia",dateStyle:preferences.dateFormat,timeStyle:"short"}).format(new Date(value));
}
