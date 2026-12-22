import type {Locale} from "../config/locales";
import type {PublicCalendarStatus} from "./machine-calendar";
export const availabilityOptions=["available","rented","reserved","repair","sold","unknown"] as const;
export type AvailabilityFilter=typeof availabilityOptions[number];
export function parseAvailability(value:unknown):AvailabilityFilter|"" {
 return typeof value==="string"&&availabilityOptions.some(v=>v===value)?value as AvailabilityFilter:"";
}
export function matchesAvailability(event:PublicCalendarStatus|undefined,filter:AvailabilityFilter|"") {
 if(!filter)return true;
 const status=event?.status;
 const publicStatus=status==="available"||status==="rented"||status==="reserved"||status==="repair"||status==="sold"?status:"unknown";
 return publicStatus===filter;
}
export const availabilityCopy:Record<Locale,{label:string;all:string;available:string;rented:string;reserved:string;repair:string;sold:string;unknown:string}>={
 bg:{label:"Наличност",all:"Всички статуси",available:"Налични",rented:"Под наем",reserved:"Резервирани",repair:"За профилактика / В сервиз",sold:"Продадени",unknown:"Без потвърден статус"},
 en:{label:"Availability",all:"All statuses",available:"Available",rented:"On rent",reserved:"Reserved",repair:"In service",sold:"Sold",unknown:"Unconfirmed"},
 el:{label:"Διαθεσιμότητα",all:"Όλες οι καταστάσεις",available:"Διαθέσιμα",rented:"Μισθωμένα",reserved:"Κρατημένα",repair:"Σε επισκευή",sold:"Πωλημένα",unknown:"Χωρίς επιβεβαίωση"},
 sr:{label:"Dostupnost",all:"Svi statusi",available:"Dostupno",rented:"Iznajmljeno",reserved:"Rezervisano",repair:"Na servisu",sold:"Prodato",unknown:"Nepotvrđeno"}
};
