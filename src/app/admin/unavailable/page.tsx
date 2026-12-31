import Link from "next/link";
import { AdminFrame, adminStyles as styles } from "../admin-ui";

export default function AdminUnavailablePage() {
  return <AdminFrame><section className={`${styles.card} ${styles.authCard}`}>
    <h1>Служебната услуга е временно недостъпна</h1>
    <p className={styles.muted}>Не можем да потвърдим достъпа ви в момента. Опитайте отново по-късно.</p>
    <Link href="/admin/login">Към вход</Link>
  </section></AdminFrame>;
}
