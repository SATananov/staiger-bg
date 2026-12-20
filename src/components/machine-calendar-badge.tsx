import type {Locale} from "@/config/locales";
import {calendarLabel,type PublicCalendarStatus} from "@/services/machine-calendar";
export function MachineCalendarBadge({locale,event,fallback=false}:{locale:Locale;event?:PublicCalendarStatus;fallback?:boolean}) {
 const label=calendarLabel(locale,event);
 if(!label||!event) {
  if(!fallback)return null;
  const message={bg:"Свържете се с нас за наличност",en:"Contact us for availability",el:"Επικοινωνήστε μαζί μας για διαθεσιμότητα",sr:"Kontaktirajte nas za dostupnost"}[locale];
  return <span style={{display:"inline-block",background:"#e2e8f0",color:"#334155",borderRadius:6,padding:"6px 10px",fontSize:".85rem",fontWeight:700}}>{message}</span>;
 }
 const colors={available:["#dcfce7","#166534"],reserved:["#fef3c7","#854d0e"],rented:["#fee2e2","#991b1b"],repair:["#ffedd5","#9a3412"],sold:["#e2e8f0","#334155"],planned:["#e2e8f0","#334155"],closed:["#e2e8f0","#334155"]};
 const [background,color]=colors[event.status];
 return <span style={{display:"inline-block",background,color,borderRadius:6,padding:"4px 9px",fontSize:".85rem",fontWeight:700}}>{label}</span>;
}
