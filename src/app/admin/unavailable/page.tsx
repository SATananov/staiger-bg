import Link from "next/link";
import { AdminFrame, adminStyles as styles } from "../admin-ui";

export default function AdminUnavailablePage() {
  return <AdminFrame><section className={styles.card}>
    <h1>Служебната услуга е временно недостъпна</h1>
    <p className={styles.muted}>Проверете конфигурацията или опитайте по-късно. Системата отказва достъп, когато не може да потвърди самоличност, роля или MFA.</p>
    <Link href="/admin/login">Към вход</Link>
  </section></AdminFrame>;
}
