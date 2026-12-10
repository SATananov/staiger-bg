import styles from "./admin.module.css";

export default function AdminLoading() {
  return <main className={styles.workspace} aria-busy="true" aria-live="polite"><div className={styles.breadcrumbs}>Администрация / Зареждане</div><div className={styles.metricGrid}>{Array.from({ length: 6 }, (_, index) => <div className={styles.metricSkeleton} key={index} />)}</div><p className={styles.muted}>Зареждане на разрешените данни…</p></main>;
}
