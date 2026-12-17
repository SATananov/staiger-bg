"use client";
import { useEffect, useState } from "react";
import type { ActivitySummary } from "@/lib/admin/activity-model";
import styles from "../admin.module.css";

export function ActivityPanel() {
  const [summary,setSummary] = useState<ActivitySummary | null>(null);
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function load() {
      if (document.visibilityState !== "visible" || pending) return;
      pending = true;
      try {
        const response = await fetch("/api/admin/activity/summary",{cache:"no-store",signal:controller.signal});
        if (!response.ok) throw new Error("unavailable");
        const data = await response.json() as ActivitySummary;
        if (!controller.signal.aborted) { setSummary(data); setFailed(false); }
      } catch {
        if (!controller.signal.aborted) { setSummary(null); setFailed(true); }
      } finally { pending = false; }
    }
    void load();
    const timer = window.setInterval(load,60000);
    document.addEventListener("visibilitychange",load);
    return () => {controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",load);};
  },[]);
  const value = (n: number | null | undefined) => typeof n==="number" ? n.toLocaleString("bg-BG") : "—";
  return <section className={styles.section} aria-labelledby="activity-title">
    <h2 id="activity-title">Активност в момента</h2>
    <div className={styles.metricGrid}>
      <section className={styles.metricCard}><h2>Служители онлайн</h2><div className={styles.metricValue}>{value(summary?.staffOnline)}</div><p className={styles.metricNote}>През последните 5 минути</p></section>
      <section className={styles.metricCard}><h2>Служители с достъп</h2><div className={styles.metricValue}>{value(summary?.staffTotal)}</div></section>
      <section className={styles.metricCard}><h2>Посещения онлайн</h2><div className={styles.metricValue}>{value(summary?.visitorsOnline)}</div><p className={styles.metricNote}>{summary && summary.visitorsOnline===null?"Статистиката не е включена":"Приблизителен брой активни раздели"}</p></section>
      <section className={styles.metricCard}><h2>Посещения днес</h2><div className={styles.metricValue}>{value(summary?.visitorsToday)}</div><p className={styles.metricNote}>{summary && summary.visitorsToday===null?"Статистиката не е включена":"Приблизителен брой за деня"}</p></section>
    </div>
    {!summary && <p className={styles.muted} role="status">{failed?"Статистиката временно не е достъпна.":"Зареждане на статистиката…"}</p>}
  </section>;
}
