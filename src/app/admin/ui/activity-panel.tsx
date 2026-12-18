"use client";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import { useEffect, useState } from "react";
import type { ActivitySummary } from "@/lib/admin/activity-model";
import styles from "../admin.module.css";

export function ActivityPanel() {
  const {locale,t}=useAdminLocale();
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
  const value = (n: number | null | undefined) => typeof n==="number" ? n.toLocaleString(locale) : "—";
  return <section className={styles.section} aria-labelledby="activity-title">
    <h2 id="activity-title">{t("Активност в момента")}</h2>
    <div className={styles.metricGrid}>
      <section className={styles.metricCard}><h2>{t("Служители онлайн")}</h2><div className={styles.metricValue}>{value(summary?.staffOnline)}</div><p className={styles.metricNote}>{t("През последните 5 минути")}</p></section>
      <section className={styles.metricCard}><h2>{t("Служители с достъп")}</h2><div className={styles.metricValue}>{value(summary?.staffTotal)}</div></section>
      <section className={styles.metricCard}><h2>{t("Посещения онлайн")}</h2><div className={styles.metricValue}>{value(summary?.visitorsOnline)}</div><p className={styles.metricNote}>{summary && summary.visitorsOnline===null?t("Статистиката не е включена"):t("Приблизителен брой активни раздели")}</p></section>
      <section className={styles.metricCard}><h2>{t("Посещения днес")}</h2><div className={styles.metricValue}>{value(summary?.visitorsToday)}</div><p className={styles.metricNote}>{summary && summary.visitorsToday===null?t("Статистиката не е включена"):t("Приблизителен брой за деня")}</p></section>
    </div>
    {!summary && <p className={styles.muted} role="status">{failed?t("Статистиката временно не е достъпна."):t("Зареждане на статистиката…")}</p>}
  </section>;
}
