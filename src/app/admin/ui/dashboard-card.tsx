"use client";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import type { AdminDataState } from "@/lib/admin/data-state";
import styles from "../admin.module.css";
import { StatePanel } from "./components";

export function MetricCard({ label, state, description }: { label: string; state: AdminDataState<number>; description?: string }) {
  const {locale,t:tr}=useAdminLocale();
  return <section className={styles.metricCard} aria-label={tr(label)}>
    <h2>{tr(label)}</h2>
    {state.kind === "ready" ? <>
      <div className={styles.metricValue}>{new Intl.NumberFormat(locale).format(state.value)}</div>
      <p className={styles.metricNote}>{state.value === 0 ? tr("Няма записи.") : description ?? tr("Текущ брой записи.")}</p>
    </> : <StatePanel state={state.kind} />}
  </section>;
}
