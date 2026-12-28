import Link from "next/link";
import {MachineThumbnail} from "../machines/machine-thumbnail";
import {completeCalendarEntry} from "./actions";
import type {CalendarEntry,CalendarMachine} from "./workspace";
import ui from "./bulk-availability.module.css";

export function ReturnReview({machines,entries,today,canComplete}:{canComplete:boolean;machines:CalendarMachine[];entries:CalendarEntry[];today:string}){
 const byListing=new Map(machines.flatMap(m=>m.listing_ids.map(id=>[id,m] as const)));
 const overdue=entries.filter(e=>e.status==="rented"&&["reservation","calendar"].includes(e.source)&&
  e.ends_on&&e.ends_on<today&&byListing.has(e.listing_id));
 if(!overdue.length)return null;
 return <section className={ui.panel} aria-labelledby="return-review-title">
  <h2 id="return-review-title">За потвърждение на връщане · {overdue.length}</h2>
  <p>Проверете дали клиентът е удължил наема. От третия ден след срока се показва очаквана наличност. Реалното връщане се потвърждава отделно.</p>
  <div className={ui.list}>{overdue.map(e=>{
   const m=byListing.get(e.listing_id)!;
   const days=Math.round((Date.parse(today+"T12:00:00Z")-Date.parse(e.ends_on+"T12:00:00Z"))/86400000);
   return <article className={ui.returnRow} key={e.source+e.id}>
    <div><MachineThumbnail preview={m.preview} label={m.title}/><strong>{m.code} · {m.title}</strong><p>Край на наема {e.ends_on!.split("-").reverse().join(".")} · {days} дни след срока</p>
     <small>{days>=3?"Очаквана наличност · връщането не е потвърдено":"Изчаква потвърждение"}</small></div>
    <Link href={"/admin/workspace/availability?listing="+e.listing_id+"&date="+today}>Преглед на календара</Link>
    {canComplete&&<form action={completeCalendarEntry}>
     <input type="hidden" name="listing" value={e.listing_id}/><input type="hidden" name="id" value={e.id}/>
     <input type="hidden" name="source" value={e.source}/>
     <label><input type="checkbox" name="confirm" required/> Потвърждавам връщането</label>
     <button type="submit">Приключи наема</button>
    </form>}
   </article>;
  })}</div>
 </section>;
}
