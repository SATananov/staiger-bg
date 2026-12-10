import Link from "next/link";
import { AdminFrame, Feedback, adminStyles as styles } from "../../admin-ui";

export default function RecoverySentPage() {
  return <AdminFrame><section className={styles.card}>
    <h1>Проверете пощата си</h1>
    <Feedback ok>Ако адресът е разпознат, ще получите инструкции за възстановяване.</Feedback>
    <p className={styles.muted}>Не споделяйте връзката за възстановяване. Тя изтича според настройката на Supabase Auth.</p>
    <Link href="/admin/login">Към вход</Link>
  </section></AdminFrame>;
}
