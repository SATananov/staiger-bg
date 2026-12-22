import type {ServiceCheck} from "./service-checklist-catalog";
export const SERVICE_PATH="/admin/workspace/services";
export const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const modes={workshop:"Стационарен сервиз",mobile:"Мобилен сервиз"};
export const states={draft:"Чернова",planned:"Планирана",in_progress:"В изпълнение",completed:"Приключена",cancelled:"Отказана"};
export const categories={diagnostics:"Диагностика",inspection:"Инспекция",repair:"Ремонт",maintenance:"Профилактика",commissioning:"Въвеждане в експлоатация",other:"Друго"};
export type Mode=keyof typeof modes;
export type State=keyof typeof states;
export type Technician={id:string;name:string;title:string;role:"lead"|"technician";note:string;shift:string;start:string;end:string};
export type Details={category:string;location:string;planned_start:string;planned_end:string;actual_start:string;actual_end:string;symptoms:string;diagnosis:string;work:string;parts:string;notes:string;contact:string};
export type Order={id:string;number:number|string;version:number;state:State;mode:Mode;checklist?:ServiceCheck[];ownership?:"internal"|"customer";return_reservation_id?:string|null;customer_id:string|null;listing_id:string|null;customer_name:string;machine_name:string;machine_code:string;details:Details;technicians:Technician[];updated_at:string;events?:{action:string;at:string}[]};
export type Person={id:string;name:string;title:string};
export const detailKeys=["category","location","planned_start","planned_end","actual_start","actual_end","symptoms","diagnosis","work","parts","notes","contact"] as const;
export const numberLabel=(n:number|string)=>"SRV-"+String(n).padStart(6,"0");
export function displayDate(v?:string){if(!v)return "—";const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(v);return m?m[3]+"."+m[2]+"."+m[1]+" "+m[4]:v;}
