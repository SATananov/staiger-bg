import Link from "next/link";
import { requestPasswordRecoveryAction } from "../../actions";
import { AdminFrame, adminStyles as styles } from "../../admin-ui";

export default function ForgotPasswordPage() {
  return <AdminFrame><section className={styles.card}>
    <h1>Възстановяване на достъп</h1>
    <p className={styles.muted}>Ако адресът е свързан с активен служебен профил, ще получите защитена връзка.</p>
    <form className={styles.form} action={requestPasswordRecoveryAction}>
      <label className={styles.field}>Служебен имейл<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <button className={styles.button} type="submit">Изпрати връзка</button>
    </form>
    <p className={styles.muted}><Link href="/admin/login">Назад към вход</Link></p>
  </section></AdminFrame>;
}
