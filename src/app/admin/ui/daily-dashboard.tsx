"use client";
import {readWorkRequests} from "@/lib/admin/work-request-reader";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import {hasPermission,type StaffRole} from "@/lib/admin/permissions";
import {NavIcon} from "../navigation/icons";
import {useCalendarReminders} from "./dashboard-calendar-reminders";
import ui from "./daily-dashboard.module.css";
import {parseDashboardCount,type CountState} from "@/lib/admin/dashboard-count";

const words={
 bg:{"title":"Табло","lead":"Ежедневна работа и бърз достъп до основните модули.","today":"За обработка","rentalRequests":"Заявки за наем","service":"Сервизни заявки","calendar":"Наличност и календар","inquiries":"Клиентски запитвания","open":"Отвори","pending":"Чакащи заявки","unavailable":"Данните са недостъпни","loading":"Зареждане","actions":"Бързи действия","machine":"Нова машина","customer":"Нов клиент","quote":"Нова оферта","documents":"Документи","workspaces":"Работни области","machines":"Машини","rentals":"Под наем","sales":"Продажби","clients":"Клиенти","pages":"Страници на сайта","media":"Медийно студио","events":"Предстоящи събития","refresh":"Обнови"},
 en:{"title":"Dashboard","lead":"Daily work and quick access to your workspaces.","today":"To process","rentalRequests":"Rental requests","service":"Service requests","calendar":"Availability and calendar","inquiries":"Customer enquiries","open":"Open","pending":"Pending requests","unavailable":"Data unavailable","loading":"Loading","actions":"Quick actions","machine":"New machine","customer":"New customer","quote":"New quote","documents":"Documents","workspaces":"Workspaces","machines":"Machines","rentals":"Rentals","sales":"Sales","clients":"Customers","pages":"Website pages","media":"Media studio","events":"Upcoming events","refresh":"Refresh"},
 el:{"title":"Πίνακας","lead":"Καθημερινή εργασία και γρήγορη πρόσβαση.","today":"Προς επεξεργασία","rentalRequests":"Αιτήματα ενοικίασης","service":"Αιτήματα σέρβις","calendar":"Διαθεσιμότητα και ημερολόγιο","inquiries":"Αιτήματα πελατών","open":"Άνοιγμα","pending":"Εκκρεμή αιτήματα","unavailable":"Μη διαθέσιμα δεδομένα","loading":"Φόρτωση","actions":"Γρήγορες ενέργειες","machine":"Νέο μηχάνημα","customer":"Νέος πελάτης","quote":"Νέα προσφορά","documents":"Έγγραφα","workspaces":"Χώροι εργασίας","machines":"Μηχανήματα","rentals":"Ενοικιάσεις","sales":"Πωλήσεις","clients":"Πελάτες","pages":"Σελίδες ιστοτόπου","media":"Στούντιο πολυμέσων","events":"Προσεχή συμβάντα","refresh":"Ανανέωση"},
 sr:{"title":"Kontrolna tabla","lead":"Dnevni rad i brz pristup radnim prostorima.","today":"Za obradu","rentalRequests":"Zahtevi za najam","service":"Servisni zahtevi","calendar":"Dostupnost i kalendar","inquiries":"Upiti klijenata","open":"Otvori","pending":"Zahtevi na čekanju","unavailable":"Podaci nisu dostupni","loading":"Učitavanje","actions":"Brze radnje","machine":"Nova mašina","customer":"Novi klijent","quote":"Nova ponuda","documents":"Dokumenti","workspaces":"Radni prostori","machines":"Mašine","rentals":"Najam","sales":"Prodaja","clients":"Klijenti","pages":"Stranice sajta","media":"Medijski studio","events":"Predstojeći događaji","refresh":"Osveži"}
};
function RequestCards(){
 const {locale}=useAdminLocale(),c=words[locale];
 const [counts,setCounts]=useState<[CountState,CountState]>([{kind:"loading"},{kind:"loading"}]);
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  async function load(path:string,index:0|1){
   let result:CountState={kind:"unavailable"};
   try{
    const response=await readWorkRequests(path as "/api/admin/service-requests" | "/api/admin/rental-requests");
    if(response.ok)result=parseDashboardCount(await response.json());
   }catch{/* Leave the count unavailable. */}
   if(!controller.signal.aborted)setCounts(prev=>index===0?[result,prev[1]]:[prev[0],result]);
  }
  void load("/api/admin/rental-requests",0);
  void load("/api/admin/service-requests",1);
  return()=>controller.abort();
 },[revision]);
 const cards=[
  {label:c.rentalRequests,href:"/admin/workspace/rental-requests",icon:"rental",count:counts[0]},
  {label:c.service,href:"/admin/workspace/services/requests",icon:"service",count:counts[1]},
  {label:c.calendar,href:"/admin/workspace/availability",icon:"calendar"},
  {label:c.inquiries,href:"/admin/workspace/inquiries",icon:"inbox"}
 ];
 return <section className={ui.section} aria-labelledby="daily-tasks-title">
  <div className={ui.sectionHead}><h2 id="daily-tasks-title">{c.today}</h2>
   <button type="button" className={ui.refresh} onClick={()=>setRevision(n=>n+1)}>{c.refresh}</button>
  </div>
  <div className={ui.cards}>{cards.map(card=><Link key={card.href} href={card.href} prefetch={false} className={ui.card}>
   <span className={ui.icon}><NavIcon name={card.icon}/></span>
   <span className={ui.cardBody}><strong>{card.label}</strong>
    <small>{card.count?(card.count.kind==="ready"?c.pending:card.count.kind==="loading"?c.loading:c.unavailable):c.open}</small>
   </span>
   {card.count&&<b className={ui.count} aria-label={card.count.kind==="ready"?String(card.count.count):c.unavailable}>
    {card.count.kind==="ready"?card.count.count:"—"}</b>}
   <span className={ui.arrow} aria-hidden="true">→</span>
  </Link>)}</div>
 </section>;
}
const eventHeadings={
 bg:{overdue:"За проверка · просрочени",upcoming:"Предстоящи събития",more:"Покажи още",date:"Дата"},
 en:{overdue:"Overdue · review",upcoming:"Upcoming events",more:"Show more",date:"Date"},
 el:{overdue:"Εκπρόθεσμα · έλεγχος",upcoming:"Προσεχή συμβάντα",more:"Περισσότερα",date:"Ημερομηνία"},
 sr:{overdue:"Za proveru · zakasnelo",upcoming:"Predstojeći događaji",more:"Prikaži još",date:"Datum"}
};
function formatEventDate(value:string,locale:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return value;
 const date=new Date(value+"T12:00:00Z");
 return Number.isNaN(date.getTime())?value:new Intl.DateTimeFormat(locale,{day:"2-digit",month:"short",year:"numeric",timeZone:"UTC"}).format(date);
}

export function DailyDashboard({roles,visibility}:{roles:StaffRole[];visibility:{tasks:boolean;calendar:boolean;actions:boolean;spaces:boolean}}){
 const {locale}=useAdminLocale(),c=words[locale];
 const reminders=useCalendarReminders(visibility.calendar);
 const manage=hasPermission(roles,"customers:manage");
 const draft=hasPermission(roles,"content:draft");
 const actions=[
  ...(draft?[{label:c.machine,href:"/admin/workspace/machines/new"}]:[]),
  ...(manage?[{label:c.customer,href:"/admin/workspace/customers/new"},{label:c.quote,href:"/admin/workspace/client-quotes/new"}]:[]),
  {label:c.documents,href:"/admin/workspace/documents"}
 ];
 const spaces=[
  ...(manage?[{label:c.rentals,href:"/admin/workspace/rentals",icon:"rental"},{label:c.clients,href:"/admin/workspace/customers",icon:"people"}]:[]),
  {label:c.machines,href:"/admin/workspace/machines",icon:"machine"},
  {label:c.sales,href:"/admin/workspace/sales",icon:"sales"},
  ...(draft?[{label:c.media,href:"/admin/workspace/media-studio",icon:"image"},{label:c.pages,href:"/admin/workspace/pages",icon:"globe"}]:[])
 ];
 const eventLabels:Record<string,string[]>={
  bg:["Проверка за просрочено връщане","Очаквано връщане днес","Предстоящо връщане","Предстояща резервация","Планиран край на ремонт"],
  en:["Check overdue return","Return expected today","Upcoming return","Upcoming reservation","Scheduled repair end"],
  el:["Έλεγχος επιστροφής","Επιστροφή σήμερα","Προσεχής επιστροφή","Προσεχής κράτηση","Τέλος επισκευής"],
  sr:["Provera vraćanja","Povratak danas","Predstojeći povratak","Predstojeća rezervacija","Kraj popravke"]
 };
 const kinds=["overdue","returnToday","returnTomorrow","reservation","repairEnd"];
 const events=manage&&visibility.calendar?reminders.filter(r=>typeof r.machineId==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r.machineId)&&kinds.includes(r.kind)):[];
 return <div className={ui.dashboard}>
  <header className={ui.heading}><div><p className={ui.eyebrow}>STAIGER BG</p><h1>{c.title}</h1><p>{c.lead}</p></div></header>
  {manage&&visibility.tasks&&<RequestCards/>}
  {(["overdue","upcoming"] as const).map(group=>{
   const rows=events.filter(r=>group==="overdue"?r.kind==="overdue":r.kind!=="overdue");
   if(!rows.length)return null;
   const renderRow=(r:(typeof events)[number])=><Link key={r.key} href={"/admin/workspace/machines/"+encodeURIComponent(r.machineId)} prefetch={false} className={ui.eventRow}>
    <span className={ui.eventName}><strong>{r.code}</strong><small>{eventLabels[locale][kinds.indexOf(r.kind)]}</small></span>
    <time dateTime={r.date}>{formatEventDate(r.date,locale)}</time><span aria-hidden="true">→</span>
   </Link>;
   return <section key={group} className={`${ui.section} ${ui.eventSection} ${group==="overdue"?ui.overdue:""}`} aria-labelledby={"daily-"+group}>
    <div className={ui.sectionHead}><h2 id={"daily-"+group}>{eventHeadings[locale][group]}</h2><span className={ui.eventCount}>{rows.length}</span></div>
    <div className={ui.eventList}>{rows.slice(0,4).map(renderRow)}
     {rows.length>4&&<details className={ui.more}><summary>{eventHeadings[locale].more} ({rows.length-4})</summary>{rows.slice(4).map(renderRow)}</details>}
    </div>
   </section>;
  })}
  {visibility.actions&&<section className={`${ui.section} ${ui.compact}`} aria-labelledby="daily-actions-title"><div className={ui.sectionHead}><h2 id="daily-actions-title">{c.actions}</h2></div>
   <div className={ui.actions}>{actions.map(a=><Link key={a.href} href={a.href} prefetch={false}>{a.label} <span aria-hidden="true">→</span></Link>)}</div>
  </section>}
  {visibility.spaces&&<section className={`${ui.section} ${ui.compact}`} aria-labelledby="daily-spaces-title"><div className={ui.sectionHead}><h2 id="daily-spaces-title">{c.workspaces}</h2></div>
   <div className={ui.spaces}>{spaces.map(s=><Link key={s.href} href={s.href} prefetch={false}><NavIcon name={s.icon}/>{s.label}<span aria-hidden="true">→</span></Link>)}</div>
  </section>}
 </div>;
}
