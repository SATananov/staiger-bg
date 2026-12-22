import type {Locale} from "@/config/locales";
import {calendarLabel, calendarLabels, type CalendarStatus, type PublicCalendarStatus} from "@/services/machine-calendar";

const colors:Record<CalendarStatus,string> = {
 available:"#22865a", reserved:"#b77913", rented:"#bb1924", repair:"#7546b8",
 sold:"#475569", planned:"#64748b", closed:"#64748b"
};
const unknownColor="#8795a5";
const copy:Record<Locale,{unknown:string;legend:string; explanations:Record<string,string>}> = {
 bg:{unknown:"Свържете се с нас",legend:"Легенда на наличността",explanations:{
 available:"Машината е отбелязана като налична.",reserved:"Има резервация за определен период.",rented:"Машината е отдадена под наем.",repair:"Машината е в сервиз или профилактика.",sold:"Машината е продадена.",unknown:"Наличността не е потвърдена. Свържете се с нас за актуална информация."}},
 en:{unknown:"Contact us",legend:"Availability legend",explanations:{
 available:"The machine is marked available.",reserved:"A reservation exists for a period.",rented:"The machine is currently rented.",repair:"The machine is in service or preventive maintenance.",sold:"The machine has been sold.",unknown:"Availability is unconfirmed. Contact us for current information."}},
 el:{unknown:"Επικοινωνήστε μαζί μας",legend:"Υπόμνημα διαθεσιμότητας",explanations:{
 available:"Το μηχάνημα είναι διαθέσιμο.",reserved:"Υπάρχει κράτηση για συγκεκριμένη περίοδο.",rented:"Το μηχάνημα είναι μισθωμένο.",repair:"Το μηχάνημα βρίσκεται σε συντήρηση.",sold:"Το μηχάνημα έχει πωληθεί.",unknown:"Η διαθεσιμότητα δεν έχει επιβεβαιωθεί. Επικοινωνήστε μαζί μας."}},
 sr:{unknown:"Kontaktirajte nas",legend:"Legenda dostupnosti",explanations:{
 available:"Mašina je označena kao dostupna.",reserved:"Postoji rezervacija za određeni period.",rented:"Mašina je iznajmljena.",repair:"Mašina je na servisu ili preventivnom održavanju.",sold:"Mašina je prodata.",unknown:"Dostupnost nije potvrđena. Kontaktirajte nas za informacije."}}
};
const statuses = ["available","reserved","rented","repair","sold","unknown"] as const;
function Dot({color}:{color:string}) {
 return <span aria-hidden="true" style={{display:"inline-block",width:12,height:12,flex:"0 0 12px",borderRadius:"50%",background:color}}/>;
}
export function MachineCalendarBadge({locale,event,fallback=false,legend=false}:{locale:Locale;event?:PublicCalendarStatus;fallback?:boolean;legend?:boolean}) {
 const label=calendarLabel(locale,event);
 if(!label&&!fallback&&!legend)return null;
 const status=label&&event?event.status:"unknown";
 const c=copy[locale], text=label||c.unknown;
 const color=status==="unknown"?unknownColor:colors[status];
 const indicator=<><Dot color={color}/><span>{text}</span></>;
 const style={display:"inline-flex",alignItems:"center",gap:7,color:"#334155",fontSize:".85rem",fontWeight:700} as const;
 if(!legend)return <span title={c.explanations[status]} style={style}>{indicator}</span>;
 return <details style={{marginBottom:10,color:"#334155"}}>
  <summary title={c.explanations[status]} style={{...style,cursor:"pointer",minHeight:32,listStyle:"none"}}>{indicator}<span aria-hidden="true">⌄</span></summary>
  <div style={{background:"#fff",border:"1px solid #c9d6e2",borderRadius:8,padding:12,marginTop:4}}>
   <p style={{margin:"0 0 8px",fontWeight:700}}>{c.legend}</p>
   <ul style={{listStyle:"none",padding:0,margin:0,display:"grid",gap:8}}>
    {statuses.map(key=><li key={key} style={{display:"flex",alignItems:"baseline",gap:8,fontSize:".85rem"}}>
      <Dot color={key==="unknown"?unknownColor:colors[key]}/>
      <span><strong>{key==="unknown"?c.unknown:calendarLabels[locale][key]}</strong> — {c.explanations[key]}</span>
    </li>)}
   </ul>
  </div>
 </details>;
}
