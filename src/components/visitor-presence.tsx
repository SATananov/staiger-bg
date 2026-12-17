"use client";
import { useEffect, useSyncExternalStore } from "react";
import type { Locale } from "@/config/locales";

const COPY = {
  bg: { title:"Помогнете ни да измерваме посещенията на сайта чрез приблизителна статистика.", yes:"Разреши", no:"Не, благодаря", stop:"Изключи статистиката" },
  en: { title:"Help us measure website visits using approximate statistics.", yes:"Allow", no:"No, thanks", stop:"Disable visit statistics" },
  el: { title:"Βοηθήστε μας να μετρήσουμε τις επισκέψεις με κατά προσέγγιση στατιστικά.", yes:"Αποδοχή", no:"Όχι, ευχαριστώ", stop:"Απενεργοποίηση στατιστικών" },
  sr: { title:"Помозите нам да меримо посете помоћу приближне статистике.", yes:"Дозволи", no:"Не, хвала", stop:"Искључи статистику" },
};
const choiceKey = "staiger_visit_choice";
const tabKey = "staiger_visit_tab";

function getChoice(): "yes"|"no"|"unavailable"|null {
  try {
    const value=sessionStorage.getItem(choiceKey);
    return value==="yes" || value==="no" ? value : null;
  } catch {return "unavailable";}
}
function subscribe(callback: () => void) {
  window.addEventListener("staiger-visit-choice",callback);
  return ()=>window.removeEventListener("staiger-visit-choice",callback);
}
function getServerChoice(): "unavailable" {return "unavailable";}
export function VisitorPresence({locale}:{locale:Locale}) {
  const choice=useSyncExternalStore(subscribe,getChoice,getServerChoice);
  function choose(value:"yes"|"no") {
    try {
      sessionStorage.setItem(choiceKey,value);
      if (value==="no") sessionStorage.removeItem(tabKey);
      window.dispatchEvent(new Event("staiger-visit-choice"));
    } catch { /* No storage: no activity. */ }
  }
  useEffect(()=>{
    if (choice!=="yes") return;
    let token:string;
    try {
      token = sessionStorage.getItem(tabKey) || crypto.randomUUID();
      sessionStorage.setItem(tabKey,token);
    } catch { return; }
    const controller = new AbortController();
    let pending=false;
    async function touch() {
      if (document.visibilityState!=="visible" || pending) return;
      pending=true;
      try { await fetch("/api/public-visitor-activity",{method:"POST",headers:{"Content-Type":"text/plain"},body:token,credentials:"omit",cache:"no-store",signal:controller.signal}); }
      catch { /* Analytics must not block navigation. */ }
      finally { pending=false; }
    }
    void touch();
    const timer=window.setInterval(touch,60000);
    document.addEventListener("visibilitychange",touch);
    return ()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",touch);};
  },[choice]);
  if (choice==="unavailable" || choice==="no") return null;
  const t=COPY[locale];
  return <aside className="visitor-activity-choice" aria-label={t.title}>
    {choice===null ? <><span>{t.title}</span><button type="button" onClick={()=>choose("yes")}>{t.yes}</button><button type="button" onClick={()=>choose("no")}>{t.no}</button></> : <button type="button" onClick={()=>choose("no")}>{t.stop}</button>}
  </aside>;
}
