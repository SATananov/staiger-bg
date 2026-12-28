"use client";
import {useEffect,useState} from "react";




type Reminder={key:string;kind:string;code:string;date:string;machineId:string};
export function useCalendarReminders(enabled=true){
 const [items,setItems]=useState<Reminder[]>([]);
 useEffect(()=>{
  if(!enabled)return;
  const controller=new AbortController();
  let pending=false;
  async function poll(){
   if(document.visibilityState!=="visible"||pending)return;
   pending=true;
   try{
    const response=await fetch("/api/admin/calendar-reminders",{cache:"no-store",signal:controller.signal});
    const data=response.ok?await response.json():null;
    if(!controller.signal.aborted)setItems(Array.isArray(data?.items)?data.items:[]);
   }catch{
    if(!controller.signal.aborted)setItems([]);
   }finally{pending=false;}
  }
  void poll();
  const timer=window.setInterval(poll,60000);
  document.addEventListener("visibilitychange",poll);
  return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",poll);};
 },[enabled]);
 return items;
}
