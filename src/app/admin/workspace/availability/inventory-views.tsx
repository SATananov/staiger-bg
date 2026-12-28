import type {CalendarAccess} from "@/app/admin/staff/calendar-access-model";
import Link from "next/link";
import {CalendarWorkspace,type CalendarMachine,type CalendarEntry} from "./workspace";
import ui from "./inventory-views.module.css";

export type InventoryListing={
 id:string;kind:"rental"|"sale";code:string;review_status:string|null;publication_status:string|null;
 is_public:boolean;rental_status:string|null;sale_status:string|null;calendar_status:string|null;ends_on:string|null;
};
export type InventoryRow={machine_id:string;listings:InventoryListing[]};
export type InventoryMachine=CalendarMachine & {listings:InventoryListing[]};
export type InventoryScope="rental"|"sale"|"unpublished";
const base="/admin/workspace/availability";
const scopes:readonly {id:InventoryScope;label:string}[]=[
 {id:"rental",label:"Наеми"},{id:"sale",label:"Продажби"},{id:"unpublished",label:"Чернови и непубликувани"}
];
const saleLabels:Record<string,string>={sold:"Продадена",available:"За продажба",reserved:"Резервирана",unknown:"Непотвърдена"};
const publicationLabels:Record<string,string>={draft:"Чернова",published:"Публикувана",archived:"Архивирана",approved:"Одобрена",pending:"За преглед",rejected:"Отхвърлена"};
const label=(v:string|null)=>v?(publicationLabels[v]??v):"Без данни";

export function AvailabilityInventoryViews({machines,entries,today,scope,initialListing,initialDate,access}:{
 access:CalendarAccess;machines:InventoryMachine[];entries:CalendarEntry[];today:string;scope:InventoryScope;initialListing:string;initialDate:string;
}){
 const rentalMachines=machines.flatMap(m=>{
  const l=m.listings.find(x=>x.kind==="rental"&&x.is_public);
  return l?[{...m,listing_id:l.id,code:l.code,status:l.calendar_status??"unknown",ends_on:l.ends_on}]:[];
 });
 const saleRows=machines.flatMap(m=>m.listings.filter(l=>l.kind==="sale"&&l.is_public).map(l=>({m,l})));
 const draftRows=machines.flatMap(m=>m.listings.filter(l=>!l.is_public).map(l=>({m,l})));
 const noListings=machines.filter(m=>m.listings.length===0);
 return <div className={ui.wrapper}>
  <nav className={ui.tabs} aria-label="Изглед на наличността">
   {scopes.map(s=><Link key={s.id} prefetch={false} href={base+"?scope="+s.id}
    aria-current={scope===s.id?"page":undefined}>{s.label}</Link>)}
  </nav>
  {scope==="rental"?<CalendarWorkspace access={access} key={scope+initialListing+initialDate} machines={rentalMachines} fleetMachines={machines} entries={entries}
   today={today} initialListing={initialListing} initialDate={initialDate}/>:
   <section className={ui.panel}>
    <h1>{scope==="sale"?"Продажби":"Чернови и непубликувани"}</h1>
    <p>{scope==="sale"?"Търговски статус на публикуваните обяви за продажба.":
     "Обяви, които не са публични, и машини без обява. Проверете ги в съответното досие."}</p>
    <div className={ui.tableWrap}><table className={ui.table}>
     <thead><tr><th>Машина</th><th>Обява</th><th>{scope==="sale"?"Статус":"Публикация / преглед"}</th><th>Действие</th></tr></thead>
     <tbody>{(scope==="sale"?saleRows:draftRows).map(({m,l})=><tr key={l.id}>
      <th>{m.title}<small>{l.code}</small></th>
      <td>{l.kind==="rental"?"Наем":"Продажба"}</td>
      <td>{scope==="sale"?(saleLabels[l.calendar_status==="sold"?"sold":l.sale_status??"unknown"]??"Непотвърдена"):
       label(l.publication_status)+" · "+label(l.review_status)}</td>
      <td><Link href={"/admin/workspace/machines/"+m.machine_id}>Отвори досие</Link></td>
     </tr>)}
     {scope==="unpublished"&&noListings.map(m=><tr key={m.machine_id}>
      <th>{m.title}<small>{m.code}</small></th><td>Без обява</td><td>За проверка</td>
      <td><Link href={"/admin/workspace/machines/"+m.machine_id}>Отвори досие</Link></td>
     </tr>)}</tbody>
    </table></div>
    {scope==="sale"&&!saleRows.length&&<p>Няма публикувани обяви за продажба.</p>}
    {scope==="unpublished"&&!draftRows.length&&!noListings.length&&<p>Няма непубликувани обяви или машини без обява.</p>}
   </section>}
 </div>;
}
