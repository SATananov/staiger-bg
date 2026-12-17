"use client";
import {useEffect,useState} from "react";
import {parseActivitySummary,type ActivitySummary} from "@/lib/admin/activity-model";
import styles from "../../admin.module.css";
export function LiveActivity({initial,visitorsEnabled}:{initial:ActivitySummary|null;visitorsEnabled:boolean}){
  const [summary,setSummary]=useState(initial);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let pending=false;
    async function refresh(){
      if(document.visibilityState!=="visible"||pending)return;
      pending=true;
      try{
        const response=await fetch("/api/admin/activity/summary",{cache:"no-store",signal:controller.signal});
        const data=response.ok?parseActivitySummary(await response.json(),visitorsEnabled):null;
        if(!controller.signal.aborted){setSummary(data);setFailed(!data);}
      }catch{if(!controller.signal.aborted){setSummary(null);setFailed(true);}}
      finally{pending=false;}
    }
    void refresh();
    const timer=window.setInterval(refresh,60000);
    document.addEventListener("visibilitychange",refresh);
    return()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
  },[visitorsEnabled]);
  return <>
    <div className={styles.staffMetrics}><div><span>Активни служители</span><strong>{summary?.staffTotal??"—"}</strong></div><div><span>Служители онлайн</span><strong>{summary?.staffOnline??"—"}</strong></div><div><span>Посещения онлайн</span><strong>{summary?.visitorsOnline??"—"}</strong></div><div><span>Посещения днес</span><strong>{summary?.visitorsToday??"—"}</strong></div></div>
    {failed&&<p className={styles.notice} role="alert">Статистиката временно не е достъпна.</p>}
    <p className={styles.muted}>Обновяване през 1 минута. Онлайн означава активност през последните 5 минути.{!visitorsEnabled?" Статистиката за посещенията не е включена.":" Отчитат се приблизителни посещения само при съгласие."}</p>
  </>;
}
