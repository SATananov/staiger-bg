"use client";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import Link from "next/link";
import { useEffect,useState } from "react";
import { parseWorkSummary,summaryCount } from "@/lib/admin/work-summary";
import styles from "./admin.module.css";

export function WorkReminders({showCount=true}:{showCount?:boolean}) {
  const {t}=useAdminLocale();
  const [count,setCount]=useState<number|null>(null);
  useEffect(()=>{
    if(!showCount)return;
    const controller=new AbortController();
    let pending=false;
    async function poll(){
      if(document.visibilityState!=="visible"||pending)return;
      pending=true;
      try{
        const response=await fetch("/api/admin/work-summary",{cache:"no-store",signal:controller.signal});
        const data=response.ok?parseWorkSummary(await response.json()):null;
        if(!controller.signal.aborted)setCount(data?summaryCount(data):null);
      }catch{if(!controller.signal.aborted)setCount(null);}
      finally{pending=false;}
    }
    void poll();
    const timer=window.setInterval(poll,60000);
    document.addEventListener("visibilitychange",poll);
    return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",poll);};
  },[showCount]);
  return <Link prefetch={false} href="/admin/notifications" className={styles.staffReminderLink} aria-label={!showCount||count===null?t("Работни известия"):t("Работни известия")+": "+count}>
    <span>{t("Известия")}</span>{showCount&&count!==null&&count>0&&<strong>{count>99?"99+":count}</strong>}
  </Link>;
}
