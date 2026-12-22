import { updatePasswordAction } from "../../actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AdminFrame, Feedback, adminStyles as styles } from "../../admin-ui";
import { MfaChallengeForm } from "../../mfa-forms";

export default async function UpdatePasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const supabase = await createSupabaseServerClient();
  const { data: result, error } = await supabase.auth.getUser();
  if (error || !result.user) redirect("/admin/login?expired=1");
  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assuranceError) redirect("/admin/unavailable");
  if (assurance.currentLevel !== "aal2" && assurance.nextLevel === "aal2") {
    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    if (factorsError) redirect("/admin/unavailable");
    if (factors.totp.some((factor) => factor.status === "verified")) {
      return <AdminFrame><section className={styles.card}>
        <h1>Потвърждение на самоличността</h1>
        <p className={styles.muted}>За да смените паролата, въведете еднократния код от приложението за удостоверяване.</p>
        <MfaChallengeForm nextPath="/admin/password/update" />
      </section></AdminFrame>;
    }
  }
  const params = await searchParams;
  return <AdminFrame><section className={styles.card}>
    <h1>Задаване на нова парола</h1>
    {params.error && <Feedback>Паролите не съвпадат или не отговарят на изискванията. Изберете поне 12 знака.</Feedback>}
    <form className={styles.form} action={updatePasswordAction}>
      {params.setup === "1" && <input type="hidden" name="setup" value="1" />}
      <label className={styles.field}>Нова парола<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <label className={styles.field}>Повторете паролата<input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <button className={styles.button} type="submit">Запази новата парола</button>
    </form>
  </section></AdminFrame>;
}
