import { StatePanel } from "../../ui/components";
import styles from "../../admin.module.css";

export default function WorkspaceModuleLoading() {
  return <main className={styles.workspace} aria-busy="true"><StatePanel state="loading">Зареждане на защитената работна област…</StatePanel></main>;
}
