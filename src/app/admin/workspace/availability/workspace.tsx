"use client";
import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import type {CalendarAccess} from "@/app/admin/staff/calendar-access-model";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {MachineThumbnail,type MachinePreview} from "../machines/machine-thumbnail";
import visualStyles from "../machines/machine-thumbnail.module.css";
import {saveCalendarEvent,completeCalendarEntry} from "./actions";
import styles from "./workspace.module.css";
import {FleetCalendarView} from "./fleet-calendar-view";
export type CalendarMachine={preview?:MachinePreview;machine_id:string;listing_id:string|null;listing_ids:string[];code:string;title:string;status:string;ends_on:string|null;source:string};
export type CalendarEntry={id:string;listing_id:string;code:string;status:string;starts_on:string;ends_on:string|null;source:string};
const labels:Record<string,string>={available:"Налична",rented:"Под наем",reserved:"Резервирана",repair:"За профилактика / В сервиз",sold:"Продадена",planned:"Планирана оферта",closed:"Приключена",unknown:"Без статус"};
const statuses=["available","rented","reserved","repair","sold","unknown"];
const actions=[["rented","Дай под наем"],["reserved","Резервирай"],["repair","Изпрати в сервиз"],["sold","Отбележи продажба"],["available","Отбележи налична"]];
function dateText(s:string|null){return s?s.split("-").reverse().join("."):"—";}
function shift(s:string,n:number){const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function monday(s:string){return shift(s,-((new Date(s+"T12:00:00Z").getUTCDay()+6)%7));}
const sourceLabels:Record<string,string>={calendar:"Календар",reservation:"Резервация",maintenance:"Сервиз",sale:"Продажба",override:"Ръчен статус"};
type CalendarConflict={start:string;end:string;first:CalendarEntry;second:CalendarEntry};
function weekConflicts(machine:CalendarMachine,entries:CalendarEntry[],start:string,end:string):CalendarConflict[]{
 const blocking=new Set(["reserved","rented","repair","sold"]);
 const periods=entries.filter(e=>machine.listing_ids.includes(e.listing_id)&&blocking.has(e.status)&&
  e.starts_on<=end&&(!e.ends_on||e.ends_on>=start));
 const conflicts:CalendarConflict[]=[];
 for(let i=0;i<periods.length;i++)for(let j=i+1;j<periods.length;j++){
  const a=periods[i],b=periods[j];
  if(a.id===b.id&&a.source===b.source)continue;
  const from=[start,a.starts_on,b.starts_on].sort()[2];
  const to=[end,a.ends_on??end,b.ends_on??end].sort()[0];
  if(from<=to)conflicts.push({start:from,end:to,first:a,second:b});
 }
 return conflicts;
}
// Calendar dates are inclusive. Unknown inventory is never presented as free.
function isPeriodCandidate(machine:CalendarMachine,entries:CalendarEntry[],start:string,end:string):boolean{
 if(!machine.listing_id||!["available","rented","reserved","repair"].includes(machine.status))return false;
 if(machine.status!=="available"&&(!machine.ends_on||machine.ends_on>=start))return false;
 return !entries.some(e=>machine.listing_ids.includes(e.listing_id)&&
  ((e.status==="rented"&&e.source==="reservation"&&e.starts_on<=end)||
   (["reserved","rented","repair","sold"].includes(e.status)&&e.starts_on<=end&&(!e.ends_on||e.ends_on>=start))));
}
function validPeriodDate(value:string):boolean{
 return /^\d{4}-\d{2}-\d{2}$/.test(value)&&value>="1900-01-01"&&value<="9990-12-31"&&
  !Number.isNaN(Date.parse(value+"T12:00:00Z"))&&new Date(value+"T12:00:00Z").toISOString().slice(0,10)===value;
}
function actionLabel(status:string){
 return status==="rented"?"Управление на наема":status==="reserved"?"Управление на резервацията":
  status==="repair"?"Управление на сервиза":"Промени статуса";
}
function Badge({status}:{status:string}){return <span className={styles.badge} data-status={status}>{labels[status]??status}</span>;}
type SuggestedPeriod={start:string;end:string;days:number};
function suggestFreePeriod(machine:CalendarMachine,entries:CalendarEntry[],start:string,end:string):SuggestedPeriod|null{
 const valid=(d:string)=>d.length===10&&d>="1900-01-01"&&d<="9990-12-31"&&!Number.isNaN(Date.parse(d+"T12:00:00Z"));
 if(!machine.listing_id||!valid(start)||(end&&(!valid(end)||end<start)))return null;
 const days=end?Math.round((Date.parse(end+"T12:00:00Z")-Date.parse(start+"T12:00:00Z"))/86400000)+1:1;
 if(days<1||days>3650)return null;
 const blockers=entries.filter(e=>machine.listing_ids.includes(e.listing_id)&&
  ["reserved","rented","repair","sold"].includes(e.status)).sort((a,b)=>a.starts_on.localeCompare(b.starts_on));
 let candidate=start;
 for(const entry of blockers){
  const last=shift(candidate,days-1);
  if(last<entry.starts_on)break;
  if(entry.ends_on&&entry.ends_on<candidate)continue;
  if(!entry.ends_on||entry.ends_on>="9990-12-31")return null;
  candidate=shift(entry.ends_on,1);
 }
 const last=shift(candidate,days-1);
 if(last.length!==10||last<candidate)return null;
 return {start:candidate,end:last,days};
}
function EditDialog({machine,today,entries,close,access}:{access:CalendarAccess;machine:CalendarMachine;today:string;entries:CalendarEntry[];close:()=>void}){
 const active=entries.filter(e=>machine.listing_ids.includes(e.listing_id)&&e.starts_on<=today&&(!e.ends_on||e.ends_on>=today)&&
  ((e.source==="reservation"&&e.status==="rented")||(e.source==="calendar"&&["rented","reserved","repair"].includes(e.status))||e.source==="maintenance"));
 const ref=useRef<HTMLDialogElement>(null);
 const [status,setStatus]=useState(actions.some(([v])=>v===machine.status)?machine.status:"rented");
 const [override,setOverride]=useState(false);
 const [start,setStart]=useState(today);
 const [end,setEnd]=useState("");
 const canSuggest=["rented","reserved","repair"].includes(status);
 const needsEnd=status==="reserved"||status==="rented";
 const datesReady=!!start&&(!needsEnd||!!end);
 const suggestion=canSuggest&&datesReady?suggestFreePeriod(machine,entries,start,end):null;
 const shifted=!!suggestion&&suggestion.start!==start;
 useEffect(()=>{const dialog=ref.current;if(dialog&&!dialog.open)openFloatingDialog(dialog);},[]);
 return <dialog data-admin-window-id={`availability:${machine.machine_id}`} data-admin-window-scroll="true" ref={ref} className={styles.dialog} aria-label={machine.code} onClose={close}>
  
   <div className="admin-window-content admin-window-form-content">
  <p>{machine.title}</p>
  {access.manage&&<form action={saveCalendarEvent} className={styles.form}>
   <input type="hidden" name="listing" value={machine.listing_id??""}/>
   <label>Действие<select name="status" value={status} onChange={e=>{setStatus(e.target.value);setOverride(false);}}>{actions.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   {status==="available"?<>
    <input type="hidden" name="start" value={today}/>
    <p>Налична без крайна дата. Бъдещите резервации се запазват.</p>
   </>:<div className={styles.dates}><label>От<BulgarianDateInput name="start" required value={start} onChange={e=>setStart(e.target.value)}/></label>
    {status!=="sold"&&<label>До<BulgarianDateInput name="end" min={start||undefined} required={status==="rented"||status==="reserved"} value={end} onChange={e=>setEnd(e.target.value)}/></label>}</div>}
   {needsEnd&&!end&&<p role="status" className={styles.dateHint}>
    Въведете начална и крайна дата, за да проверите свободния период.
   </p>}
   {canSuggest&&datesReady&&<section className={styles.suggestion} aria-live="polite">
    <strong>Проверка за свободен период</strong>
    {suggestion?<><p><strong>{suggestion.days===1?"Свободна за 1 ден":("Свободна за "+suggestion.days+" дни")}</strong> · {dateText(suggestion.start)} – {dateText(suggestion.end)}</p>
     {shifted&&<small>Избраният период се застъпва. Показан е първият свободен период със същата продължителност.</small>}
     {!end&&<small>Проверката е за 1 ден. Въведете крайна дата за по-дълъг период.</small>}
     {(shifted||!end)&&<button type="button" onClick={()=>{setStart(suggestion.start);setEnd(suggestion.end);}}>Използвай тези дати</button>}
    </>:<p>Няма предложен период. Проверете датите и блокиращите записи.</p>}
    <small>Предложението отчита заредените записи. При запазване датите се проверяват отново.</small>
   </section>}
   {status!=="available"&&<div>
    <label className={styles.check}><input name="override" type="checkbox" checked={override} onChange={e=>setOverride(e.target.checked)}/> Ръчен статус с приоритет</label>
    <small>{override?"Ръчният статус има приоритет. Използвайте го само за необходима корекция.":"Изключено по подразбиране. Включете само за ръчна корекция с приоритет."}</small>
   </div>}
   <div className={styles.suggestion}>
    <strong>Какво ще се запази</strong>
    <small>{status==="available"?"Промяна на статуса на „Налична“.":
      status==="sold"?"Статус „Продадена“ от избраната дата.":
      needsEnd&&!end?"Липсва задължителна крайна дата.":
      (labels[status]??status)+" · "+dateText(start||null)+" – "+(end?dateText(end):"без крайна дата")}</small>
    <small>{override?"С ръчен приоритет.":"Календарен запис без ръчен приоритет."} Записът се проверява при запазване.</small>
   </div>
   <button className={styles.primary+" "+styles.calendarSave} disabled={(status==="available"&&active.length>0)||
    (canSuggest&&(!suggestion||shifted||((status==="reserved"||status==="rented")&&!end)))}>
    Запази календарния запис
   </button>
  </form>}
  {((access.complete&&active.length>0)||(access.manage&&machine.source==="override"))&&<aside className={styles.dialogActions} aria-label="Текущи записи">
  {access.complete&&active.length>0&&<section><h3>Приключване на текущ запис</h3>
   {active.map(e=><form key={e.source+e.id} action={completeCalendarEntry} className={styles.clear}>
    <input type="hidden" name="listing" value={e.listing_id}/>
    <input type="hidden" name="id" value={e.id}/>
    <input type="hidden" name="source" value={e.source}/>
    <label><input type="checkbox" name="confirm" required/> Потвърждавам приключването · {labels[e.status]} · {dateText(e.starts_on)}</label>
    <button>Приключи записа</button>
   </form>)}
  </section>}
  {access.manage&&machine.source==="override"&&<form action={saveCalendarEvent} className={styles.clear}>
   <input type="hidden" name="listing" value={machine.listing_id??""}/><input type="hidden" name="override" value="on"/>
   <input type="hidden" name="status" value="closed"/><input type="hidden" name="start" value={today}/>
   <button>Премахни ръчния статус</button>
  </form>}
  </aside>}
   </div>
  </dialog>;
}
function UpcomingCalendarEntries({machine,entries,today}:{machine:CalendarMachine;entries:CalendarEntry[];today:string}){
 const seen=new Set<string>();
 const upcoming=entries.filter(e=>machine.listing_ids.includes(e.listing_id)&&e.starts_on>today&&
  ["reserved","rented","repair","sold"].includes(e.status))
  .sort((a,b)=>a.starts_on.localeCompare(b.starts_on)).filter(e=>{
   const key=e.status+":"+e.starts_on+":"+(e.ends_on??"");
   if(seen.has(key))return false;
   seen.add(key);return true;
  });
 const conflict=upcoming.some((e,i)=>upcoming.slice(i+1).some(n=>
  (!e.ends_on||n.starts_on<=e.ends_on)&&(!n.ends_on||e.starts_on<=n.ends_on)));
 if(!upcoming.length)return null;
 return <div className={styles.upcoming}>
  <small>Предстоящи периоди</small>
  {upcoming.slice(0,2).map(e=><div key={e.source+e.id}>
   <Badge status={e.status}/> <small>{dateText(e.starts_on)}{e.ends_on?" – "+dateText(e.ends_on):""}</small>
  </div>)}
  {upcoming.length>2&&<small>Още {upcoming.length-2} в календара</small>}
  {conflict&&<small role="status" className={styles.conflict}>Застъпващи се периоди</small>}
 </div>;
}
export function CalendarWorkspace({machines,fleetMachines=machines,entries,today,initialListing="",initialDate="",access}:{access:CalendarAccess;machines:CalendarMachine[];fleetMachines?:CalendarMachine[];entries:CalendarEntry[];today:string;initialListing?:string;initialDate?:string}){
 const listing=initialListing;
 const [view,setView]=useState<"visual"|"machines"|"calendar">(initialListing?"calendar":"visual");
 const [search,setSearch]=useState("");
 const [filter,setFilter]=useState("");
 const [week,setWeek]=useState(()=>monday(initialDate||today));
 const [editingId,setEditingId]=useState<string|null>(null);
 const [conflictsOnly,setConflictsOnly]=useState(false);
 const [activityOnly,setActivityOnly]=useState(false);
 const [periodStart,setPeriodStart]=useState(today);
 const [periodEnd,setPeriodEnd]=useState(today);
 const [period,setPeriod]=useState<{start:string;end:string}|null>(null);
 const [periodError,setPeriodError]=useState("");
 const editing=machines.find(m=>m.machine_id===editingId)??null;

 const shown=machines.filter(m=>(!period||isPeriodCandidate(m,entries,period.start,period.end))&&(!listing||m.listing_ids.includes(listing)||m.listing_id===listing)&&(!filter||m.status===filter)&&[m.code,m.title].some(v=>(v??"").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())));
 const days=Array.from({length:7},(_,i)=>shift(week,i));
 const conflictsByMachine=new Map(shown.map(m=>[m.machine_id,weekConflicts(m,entries,week,days[6])]));
 const conflictCount=shown.filter(m=>(conflictsByMachine.get(m.machine_id)?.length??0)>0).length;
 const calendarMachines=shown.filter(m=>
  (!conflictsOnly||(conflictsByMachine.get(m.machine_id)?.length??0)>0)&&
  (!activityOnly||entries.some(e=>m.listing_ids.includes(e.listing_id)&&["reserved","rented","repair"].includes(e.status)&&
   e.starts_on<=days[6]&&(!e.ends_on||e.ends_on>=week))));

 return <div className={styles.workspace}>

  {listing&&<div className={styles.calendarHeader}>
   <p role="status">Избрана машина · {machines.find(m=>m.listing_ids.includes(listing)||m.listing_id===listing)?.code||"Няма запис в календара"}</p>
   <Link className={styles.navigationLink} href={"/admin/workspace/availability?date="+(initialDate||today)}>Към визуалния календар</Link>
  </div>}
  {!listing&&view!=="visual"&&<div className={styles.stats}>{statuses.map(s=><button key={s} data-status={s} aria-pressed={filter===s} onClick={()=>setFilter(filter===s?"":s)}>
   <strong>{machines.filter(m=>m.status===s).length}</strong><span>{labels[s]}</span></button>)}</div>}
  <div className={styles.toolbar} aria-label="Изглед и филтри">
   <div className={styles.tabs}>{!listing&&<button type="button" aria-pressed={view==="visual"} onClick={()=>setView("visual")}>Визуален календар</button>}<button aria-pressed={view==="machines"} onClick={()=>setView("machines")}>Машини</button><button aria-pressed={view==="calendar"} onClick={()=>setView("calendar")}>Седмичен календар</button></div>
   {!listing&&<label>Търсене<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Код или модел"/></label>}
   {view!=="visual"&&<label>Статус<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">Всички</option>{statuses.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label>}
  </div>
  {view==="visual"?<FleetCalendarView machines={fleetMachines} entries={entries} today={today} search={search} weeklyMachines={machines} initialDate={initialDate}/>:view==="machines"?<div className={styles.scroll}><table className={styles.table}>
   <thead><tr><th>Машина</th><th>Статус</th><th>До дата</th><th>Управление</th><th>Действие</th></tr></thead>
   <tbody>{shown.map(m=><tr key={m.machine_id}><th><div className={visualStyles.cell}><MachineThumbnail preview={m.preview} label={m.title} link={!!m.preview}/><div><Link href={"/admin/workspace/machines/"+m.machine_id}>{m.code}</Link><small>{m.title}</small></div></div></th>
    <td data-label="Статус"><Badge status={m.status}/><UpcomingCalendarEntries machine={m} entries={entries} today={today}/></td><td data-label="До дата">{dateText(m.status==="available"?null:m.ends_on)}{m.source==="automatic"&&<small>Изтекъл срок</small>}</td>
    <td data-label="Управление">{m.source==="override"?"Ръчно":"Автоматично"}</td><td data-label="Действие">{m.listing_id&&(access.manage||access.complete)?<button data-admin-window-trigger={`availability:${m.machine_id}`} onClick={()=>setEditingId(m.machine_id)}>Промени статус</button>:<Link href={"/admin/workspace/machines/"+m.machine_id}>Отвори досие</Link>}</td>
   </tr>)}</tbody></table>{!shown.length&&<p>Няма машини по тези филтри.</p>}</div>:
   <section className={styles.calendar} aria-label="Седмичен календар">
    <div className={styles.calendarHeader}>
     <div><h2>Седмичен календар</h2><p aria-live="polite">{dateText(week)} – {dateText(days[6])}</p></div>
     <div className={styles.weekNav}>
      <button type="button" onClick={()=>setWeek(shift(week,-7))} aria-label="Предишна седмица">←</button>
      <button type="button" onClick={()=>setWeek(monday(today))}>Тази седмица</button>
      <button type="button" onClick={()=>setWeek(shift(week,7))} aria-label="Следваща седмица">→</button>
     </div>
     <label className={styles.jumpDate}>Към дата<BulgarianDateInput value={week} onChange={e=>{
      const value=e.target.value;
      if(/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+"T12:00:00Z")))setWeek(monday(value));
     }}/></label>
    </div>
    <div className={styles.conflictToolbar}>
     <p role="status">{conflictCount?("Машини с потенциално застъпване: "+conflictCount):"Няма открити застъпвания за показаната седмица."}</p>
     <div className={styles.calendarFilters}>
      <label><input type="checkbox" checked={activityOnly} onChange={e=>setActivityOnly(e.target.checked)}/> Само с наем, резервация или сервиз</label>
      <label><input type="checkbox" checked={conflictsOnly} onChange={e=>setConflictsOnly(e.target.checked)}/> Само със застъпвания</label>
     </div>
    </div>
    <p className={styles.conflictHelp}>Проверяват се резервации, наеми, сервиз и продажби. Началната и крайната дата се включват. Проверете източниците преди корекция.</p>
    <div className={styles.calendarLegend}>{statuses.filter(s=>s!=="unknown").map(s=><Badge key={s} status={s}/>)}</div>
    <div className={styles.calendarScroll}>
     <table className={styles.calendarTable}>
      <thead><tr><th scope="col">Машина</th><th scope="col">
       <div className={styles.dayGrid}>{days.map((d,i)=><div key={d} className={styles.dayHeading} data-today={d===today} data-weekend={i>4}>
        <span>{["Пн","Вт","Ср","Чт","Пт","Сб","Нд"][i]}</span><strong>{dateText(d).slice(0,5)}</strong>
       </div>)}</div>
      </th></tr></thead>
      <tbody>{calendarMachines.map(m=>{
       const periods=entries.filter(e=>m.listing_ids.includes(e.listing_id)&&e.starts_on<=days[6]&&(!e.ends_on||e.ends_on>=week))
        .sort((a,b)=>a.starts_on.localeCompare(b.starts_on));
       return <tr key={m.machine_id}>
        <th scope="row"><div className={styles.calendarMachine}>
         <Link href={"/admin/workspace/machines/"+m.machine_id}>{m.code}</Link>
         <small>{m.title}</small>
         {!!conflictsByMachine.get(m.machine_id)?.length&&<details className={styles.conflictDetails}>
          <summary>Провери застъпванията ({conflictsByMachine.get(m.machine_id)!.length})</summary>
          {conflictsByMachine.get(m.machine_id)!.map((c,i)=><div key={i}>
           <strong>{dateText(c.start)}{c.end!==c.start?" – "+dateText(c.end):""}</strong>
           {[c.first,c.second].map(e=><small key={e.source+e.id}>
            {labels[e.status]??e.status} · {sourceLabels[e.source]??e.source}<br/>
            {dateText(e.starts_on)} – {e.ends_on?dateText(e.ends_on):"без крайна дата"}
           </small>)}
           <small>Проверете записите в съответните раздели преди промяна.</small>
          </div>)}
         </details>}
         {m.listing_id&&(access.manage||access.complete)&&<button data-admin-window-trigger={`availability:${m.machine_id}`} type="button" onClick={()=>setEditingId(m.machine_id)}>Промени статус</button>}
        </div></th>
        <td><div className={styles.periodGrid}>
         <div className={styles.dayBackground} aria-hidden="true">{days.map((d,i)=><span key={d} className={styles.dayCell} data-today={d===today} data-weekend={i>4} aria-hidden="true"/>)}</div>
         {periods.map((e,i)=>{
          const start=days.findIndex(d=>d>=e.starts_on);
          const end=e.ends_on?days.reduce((last,d,j)=>d<=e.ends_on! ? j : last,-1):6;
          if(start<0||end<start)return null;
          return <div key={e.source+e.id} className={styles.period} data-status={e.status}
           style={{gridColumn:(start+1)+" / "+(end+2),gridRow:i+1}}>
           <strong>{labels[e.status]??e.status}</strong>
           <small>{dateText(e.starts_on)} – {e.ends_on?dateText(e.ends_on):"без крайна дата"}</small>
          </div>;
         })}
         {!periods.length&&<span className={styles.noPeriods}>Няма записани периоди</span>}
        </div></td>
       </tr>;
      })}</tbody>
     </table>
     {!calendarMachines.length&&<p className={styles.emptyCalendar}>Няма машини по тези филтри.</p>}
    </div>
   </section>}
  {editing&&<EditDialog access={access} machine={editing} today={today} entries={entries} close={()=>setEditingId(null)}/>}
 </div>;
}

/* STAIGER_MACHINE_UNIFIED */
