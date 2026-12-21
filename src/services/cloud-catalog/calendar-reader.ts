import "server-only";
import {isLastPostgrestPage} from "./postgrest-pagination";
import {cache} from "react";
import {getSupabasePublicConfig} from "@/lib/supabase/config";
import type {PublicCalendarStatus} from "@/services/machine-calendar";
export const readPublicCalendar=cache(async()=>{
 const result:Record<string,PublicCalendarStatus>={};
 try {
  const {url,key}=getSupabasePublicConfig();
  const origin=new URL(url);
  if(origin.protocol!=="https:"||origin.pathname!=="/"||origin.username||origin.password) return result;
  const headers:Record<string,string>={apikey:key};
  if(!key.startsWith("sb_publishable_")) headers.Authorization="Bearer "+key;
  for(let offset=0;offset<20000;){
   const response=await fetch(new URL("/rest/v1/rpc/public_machine_calendar?"+new URLSearchParams({offset:String(offset),limit:"200",order:"listing_id.asc"}),origin),{headers:{...headers,Prefer:"count=exact"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});
   if(!response.ok)return {};
   const rows:unknown=await response.json();
   if(!Array.isArray(rows))return {};
   if(!rows.length)break;
   for(const row of rows)if(typeof row?.listing_id==="string"&&["available","reserved","rented","repair","sold"].includes(row.status))result[row.listing_id]={status:row.status,ends_on:typeof row.ends_on==="string"?row.ends_on:null};
   if(isLastPostgrestPage(response.headers.get("content-range"),offset,rows.length))break;
   offset+=rows.length;
  }
 }catch{return {};}
 return result;
});
