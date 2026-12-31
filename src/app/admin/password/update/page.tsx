import { updatePasswordAction } from "../../actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPasswordAccess, passwordAccessDestination } from "@/lib/admin/password-access";
import { redirect } from "next/navigation";
import { AdminFrame, Feedback, adminStyles as styles } from "../../admin-ui";

export default async function UpdatePasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let supabase;
  try { supabase = await createSupabaseServerClient(); } catch { redirect("/admin/unavailable"); }
  const destination = passwordAccessDestination(await getPasswordAccess(supabase));
  if (destination) redirect(destination);
  const params = await searchParams;
  return <AdminFrame><section className={styles.card}>
    <h1>Задаване на нова парола</h1>
    {params.error && <Feedback>Паролите не съвпадат или промяната не беше потвърдена. Изберете поне 12 знака и опитайте отново.</Feedback>}
    <form className={styles.form} action={updatePasswordAction}>
      <label className={styles.field}>Нова парола<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <label className={styles.field}>Повторете паролата<input name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
      <button className={styles.button} type="submit">Запази новата парола</button>
    </form>
  </section></AdminFrame>;
}
