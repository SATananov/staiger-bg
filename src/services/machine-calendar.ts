import type {Locale} from "@/config/locales";
export type CalendarStatus="planned"|"reserved"|"rented"|"repair"|"sold"|"available"|"closed";
export type PublicCalendarStatus={status:CalendarStatus;ends_on:string|null};
export const calendarLabels:Record<Locale,Record<CalendarStatus,string>>={
 bg:{planned:"Планирана оферта",reserved:"Резервирана",rented:"Под наем",repair:"За профилактика / В сервиз",sold:"Продадена",available:"Налична",closed:"Приключена"},
 en:{planned:"Planned quote",reserved:"Reserved",rented:"On rent",repair:"In service",sold:"Sold",available:"Available",closed:"Closed"},
 el:{planned:"Προγραμματισμένη προσφορά",reserved:"Κρατημένο",rented:"Μισθωμένο",repair:"Σε επισκευή",sold:"Πωλήθηκε",available:"Διαθέσιμο",closed:"Ολοκληρώθηκε"},
 sr:{planned:"Planirana ponuda",reserved:"Rezervisano",rented:"Iznajmljeno",repair:"Na servisu",sold:"Prodato",available:"Dostupno",closed:"Završeno"}
};
export function calendarLabel(locale:Locale,event?:PublicCalendarStatus) {
 if(!event||event.status==="planned"||event.status==="closed") return null;
 const label=calendarLabels[locale][event.status];
 const date=event.ends_on&&/^\d{4}-\d{2}-\d{2}$/.test(event.ends_on)?event.ends_on.split("-").reverse().join("."):"";
 const until={bg:"до",en:"until",el:"έως",sr:"do"}[locale];
 return label+((event.status==="rented"||event.status==="reserved"||event.status==="repair")&&date?" · "+until+" "+date:"");
}
