import {NextResponse,type NextRequest} from "next/server";
import {findTransportCity} from "@/services/transport-cities";
export const dynamic="force-dynamic";
const cache=new Map<string,{km:number;expires:number}>();
const pending=new Map<string,Promise<number>>();
let nextRequest=0;
async function roadDistance(coordinates:string,base:string):Promise<number>{
 const cached=cache.get(coordinates);
 if(cached&&cached.expires>Date.now())return cached.km;
 const existing=pending.get(coordinates);
 if(existing)return existing;
 if(pending.size>=20)throw new Error("BUSY");
 const wait=Math.max(0,nextRequest-Date.now());
 nextRequest=Date.now()+wait+1100;
 const task=(async()=>{
  if(wait)await new Promise(resolve=>setTimeout(resolve,wait));
  const response=await fetch(base+"/route/v1/driving/"+coordinates+"?overview=false&steps=false",{cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error("ROUTING_UNAVAILABLE");
  const data=await response.json() as {code?:string;routes?:{distance?:number}[]};
  const meters=data.routes?.[0]?.distance;
  if(data.code!=="Ok"||typeof meters!=="number"||!Number.isFinite(meters)||meters<0)throw new Error("NO_ROUTE");
  const km=Math.round(meters/1000);
  if(cache.size>=256)cache.delete(cache.keys().next().value!);
  cache.set(coordinates,{km,expires:Date.now()+86400000});
  return km;
 })();
 pending.set(coordinates,task);
 try{return await task;}finally{pending.delete(coordinates);}
}
export async function GET(request:NextRequest){
 const q=request.nextUrl.searchParams;
 const from=findTransportCity(q.get("fromCountry")??"",q.get("fromCity")??"");
 const to=findTransportCity(q.get("toCountry")??"",q.get("toCity")??"");
 if(!from||!to)return NextResponse.json({error:"INVALID_CITY"},{status:400});
 if(from===to)return NextResponse.json({km:0});
 // Configure OSRM_BASE_URL for a managed or self-hosted OSRM instance in production.
 const base=(process.env.OSRM_BASE_URL??"https://router.project-osrm.org").replace(/\/+$/,"");
 try{
  const coordinates=from.lon+","+from.lat+";"+to.lon+","+to.lat;
  return NextResponse.json({km:await roadDistance(coordinates,base)});
 }catch{
  return NextResponse.json({error:"ROUTE_UNAVAILABLE"},{status:503});
 }
}
