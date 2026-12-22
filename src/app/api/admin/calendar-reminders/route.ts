import {NextResponse} from "next/server";
import {requireRequestAccess} from "@/lib/admin/access";

export async function GET() {
 const headers={"Cache-Control":"private, no-store"};
 const access=await requireRequestAccess("customers:manage");
 if(!access.ok) return NextResponse.json({error:"unavailable"},{status:access.status,headers});
 if(!access.context.roles.some(r=>r==="owner"||r==="admin"))
  return NextResponse.json({error:"forbidden"},{status:403,headers});

 const [events,machines]=await Promise.all([
  access.context.client.rpc("admin_calendar_list"),
  access.context.client.rpc("admin_calendar_overview")
 ]);
 if(events.error||machines.error||!Array.isArray(events.data)||!Array.isArray(machines.data))
  return NextResponse.json({error:"unavailable"},{status:503,headers});

 const today=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Sofia"}).format(new Date());
 const next=new Date(today+"T12:00:00Z");
 next.setUTCDate(next.getUTCDate()+1);

 const horizon=new Date(today+"T12:00:00Z");
 horizon.setUTCDate(horizon.getUTCDate()+3);
 const alertUntil=horizon.toISOString().slice(0,10);

 const seen=new Set<string>();
 const items: {key:string;kind:string;code:string;date:string;machineId:string}[]=[];
 for(const event of events.data){
  if(!event||typeof event.listing_id!=="string")continue;
  const machine=machines.data.find(m=>Array.isArray(m.listing_ids)&&m.listing_ids.includes(event.listing_id));
  if(!machine||typeof machine.machine_id!=="string")continue;
  let kind="",date="";
  if(event.status==="rented"&&typeof event.ends_on==="string"&&event.ends_on<=alertUntil){
   date=event.ends_on;
   kind=date<today?"overdue":date===today?"returnToday":"returnTomorrow";
  }else if(event.status==="reserved"&&typeof event.starts_on==="string"&&event.starts_on>=today&&event.starts_on<=alertUntil){
   kind="reservation";date=event.starts_on;
  }else if(event.status==="repair"&&typeof event.ends_on==="string"&&event.ends_on>=today&&event.ends_on<=alertUntil){
   kind="repairEnd";date=event.ends_on;
  }
  if(!kind)continue;
  const key=event.listing_id+":"+kind+":"+date;
  if(seen.has(key))continue;
  seen.add(key);
  items.push({key,kind,date,code:String(event.code??""),machineId:machine.machine_id});
 }
 items.sort((a,b)=>a.date.localeCompare(b.date));
 return NextResponse.json({items},{headers});
}