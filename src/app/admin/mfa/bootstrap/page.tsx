import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MfaEnrollForm } from "../../mfa-forms";
import { AdminFrame, adminStyles as styles } from "../../admin-ui";

export default async function FirstOwnerMfaBootstrapPage() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/admin/login?expired=1");
  if (!data.user.email_confirmed_at) redirect("/admin/denied");
  const { data: assurance } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (assurance?.currentLevel === "aal2") redirect("/admin");
  return <AdminFrame signedIn><section className={styles.card}>
    <h1>Защитена начална MFA настройка</h1>
    <p className={styles.muted}>Този маршрут не създава акаунт или роля. След проверена покана/профил операторът трябва отделно да одобри първата owner роля в контролирана DEV операция.</p>
    <MfaEnrollForm nextPath="/admin" />
  </section></AdminFrame>;
}
