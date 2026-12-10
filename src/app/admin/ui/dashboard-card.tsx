import type { AdminDataState } from "@/lib/admin/data-state";
import styles from "../admin.module.css";
import { StatePanel } from "./components";

export function MetricCard({ label, state, description }: { label: string; state: AdminDataState<number>; description?: string }) {
  return <section className={styles.metricCard} aria-label={label}>
    <h2>{label}</h2>
    {state.kind === "ready" ? <>
      <div className={styles.metricValue}>{new Intl.NumberFormat("bg-BG").format(state.value)}</div>
      <p className={styles.metricNote}>{state.value === 0 ? "Потвърдена нулева стойност от текущата разрешена заявка." : description ?? "Текуща стойност от разрешено четене на приложната база."}</p>
    </> : <StatePanel state={state.kind} />}
  </section>;
}
