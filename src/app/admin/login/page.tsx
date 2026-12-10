import Link from "next/link";
import { loginAction } from "../actions";
import { AdminFrame, Feedback, adminStyles as styles } from "../admin-ui";
import { safeAdminReturnPath } from "@/lib/admin/permissions";

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = safeAdminReturnPath(typeof params.next === "string" ? params.next : null);
  return <AdminFrame>
    <section className={styles.card}>
      <h1>Вход за служители</h1>
      <p className={styles.muted}>Достъпът е само с покана за упълномощен персонал. Публична регистрация няма.</p>
      {params.error && <Feedback>Входът не беше успешен. Проверете данните или използвайте възстановяване на парола.</Feedback>}
      {params.invalid && <Feedback>Връзката е невалидна или е изтекла. Поискайте нова връзка отговорно.</Feedback>}
      {params.expired && <Feedback>Сесията е изтекла. Влезте отново.</Feedback>}
      {params.signedOut && <Feedback ok>Излязохте от профила.</Feedback>}
      {params.passwordUpdated && <Feedback ok>Паролата е променена. Влезте с новата парола.</Feedback>}
      <form className={styles.form} action={loginAction}>
        <input type="hidden" name="next" value={next} />
        <label className={styles.field}>Служебен имейл<input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
        <label className={styles.field}>Парола<input name="password" type="password" autoComplete="current-password" maxLength={1024} required /></label>
        <button className={styles.button} type="submit">Вход</button>
      </form>
      <p className={styles.muted}><Link href="/admin/password/forgot">Забравена парола?</Link></p>
    </section>
  </AdminFrame>;
}
