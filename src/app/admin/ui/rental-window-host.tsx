"use client";
import {useEffect,useRef,useState} from "react";
import {setPendingWindow,type WindowRecord} from "@/lib/admin/window-session";
import {RequestRowWindows,type RequestRow} from "../workspace/rental-requests/request-row-windows";
import {loadRentalHost} from "../workspace/rental-requests/load-rental-window";

type Entry={row:RequestRow;canReply:boolean;canManage:boolean;command:{kind:"preview"|"reply";token:number}};
export function RentalWindowHost(){
 const [entries,setEntries]=useState<Entry[]>([]),[error,setError]=useState("");
 const counter=useRef(0);
 useEffect(()=>{
  const restore=async(event:Event)=>{
   const record=(event as CustomEvent<WindowRecord>).detail;
   const reference=record.title.match(/RRQ-[0-9]+/)?.[0]??"";
   const url=new URL(record.url,location.origin);
   const id=record.requestId||url.searchParams.get("id")||"";
   const kind=record.kind??(record.title.startsWith("Отговор до клиента")?"reply":"preview");
   try{
    const result=await loadRentalHost(id,reference);
    const row=result?.row;
    if(!row){setError("Прозорецът не може да бъде зареден.");return;}
    if(!result || (kind==="reply"&&!result.canReply)){setError("Нямате право за отговор.");return;}
    setPendingWindow(record);
    const command={kind,token:++counter.current};
    setEntries(prev=>[...prev.filter(e=>e.row.id!==row.id),{row,command,canReply:result.canReply,canManage:result.canManage}]);
    setError("");
   }catch{setError("Прозорецът не може да бъде зареден.");}
  };
  window.addEventListener("admin-restore-rental-window",restore);
  return()=>window.removeEventListener("admin-restore-rental-window",restore);
 },[]);
 return <>
  {entries.map(e=><RequestRowWindows key={e.row.id} row={e.row} status="all" canReply={e.canReply} canManage={e.canManage} hostCommand={e.command}/>)}
  {error&&<div role="alert" style={{position:"fixed",right:16,bottom:64,zIndex:9999,background:"white",padding:12,border:"1px solid #b8cbd9",borderRadius:8}}>
   {error} <button type="button" onClick={()=>setError("")}>Затвори</button>
  </div>}
 </>;
}
