export type FleetStatus="available"|"rented"|"reserved"|"repair"|"sold"|"unknown"|"review";
export type FleetMachine={machine_id:string;listing_ids:string[];status:string};
export type FleetEntry={id:string;listing_id:string;status:string;source:string;starts_on:string;ends_on:string|null};
export type FleetDay={status:FleetStatus;entries:FleetEntry[];planned:boolean};
export const fleetStatuses:readonly FleetStatus[]=["available","rented","reserved","repair","sold","unknown","review"];
export const fleetLabels:Record<FleetStatus,string>={available:"Налични",rented:"Под наем",reserved:"Резервирани",repair:"В сервиз",sold:"Продадени",unknown:"Без статус",review:"За проверка"};
export function dateKey(d:Date){return d.toISOString().slice(0,10);}
export function utcDate(key:string){return new Date(key+"T12:00:00Z");}
export function shiftDay(key:string,n:number){const d=utcDate(key);d.setUTCDate(d.getUTCDate()+n);return dateKey(d);}
export function monthStart(key:string){return key.slice(0,7)+"-01";}
export function shiftMonth(key:string,n:number){const d=utcDate(monthStart(key));d.setUTCMonth(d.getUTCMonth()+n);return dateKey(d);}
export function monthCells(key:string):(string|null)[]{
 const start=monthStart(key),offset=(utcDate(start).getUTCDay()+6)%7;
 const next=shiftMonth(start,1),days:string[]=[];
 for(let d=start;d<next;d=shiftDay(d,1))days.push(d);
 const cells:(string|null)[]=[...Array<null>(offset).fill(null),...days];
 while(cells.length%7)cells.push(null);
 return cells;
}
export function indexFleetEntries(machines:FleetMachine[],entries:FleetEntry[]){
 const byListing=new Map<string,FleetEntry[]>();
 for(const e of entries){const list=byListing.get(e.listing_id)??[];list.push(e);byListing.set(e.listing_id,list);}
 return new Map(machines.map(m=>[m.machine_id,m.listing_ids.flatMap(id=>byListing.get(id)??[])]));
}
// One result per machine per day. Unknown history and unconfirmed returns stay visible.
export function fleetDay(machine:FleetMachine,entries:FleetEntry[],day:string,today:string):FleetDay{
 const active=entries.filter(e=>e.starts_on<=day&&(!e.ends_on||e.ends_on>=day));
 const blocking=active.filter(e=>["rented","reserved","repair","sold"].includes(e.status));
 const unique=blocking.filter((e,i)=>blocking.findIndex(x=>x.source===e.source&&x.id===e.id)===i);
 if(unique.length>1)return {status:"review",entries:active,planned:day>today};
 if(unique.length&&active.some(e=>e.status==="available"&&e.source==="override"))
  return {status:"review",entries:active,planned:day>today};
 // An active reservation past its expected return is not a confirmed return.
 const overdue=entries.filter(e=>e.source==="reservation"&&e.status==="rented"&&e.ends_on&&
  e.ends_on<day&&day>=today&&e.starts_on<=day);
 if(overdue.length)return {status:"review",entries:[...active,...overdue.filter(e=>!active.includes(e))],planned:day>today};
 if(day>=today&&machine.status==="sold"&&!unique.some(e=>e.status==="sold"))
  return {status:unique.length?"review":"sold",entries:active,planned:day>today};
 if(unique.length)return {status:unique[0].status as FleetStatus,entries:active,planned:day>today};
 if(active.some(e=>e.status==="available"))return {status:"available",entries:active,planned:day>today};
 if(day>=today&&machine.status==="available")return {status:"available",entries:active,planned:day>today};
 if(day>=today&&machine.status==="sold")return {status:"sold",entries:active,planned:day>today};
 return {status:"unknown",entries:active,planned:day>today};
}
