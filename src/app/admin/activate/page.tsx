import { activateInvitationAction } from "../actions";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { AdminFrame, adminStyles as styles } from "../admin-ui";

export default async function ActivateInvitationPage() {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/admin/login?expired=1");
  if (!data.user.email_confirmed_at) redirect("/admin/denied?invite=1");
  return <AdminFrame signedIn><section className={styles.card}>
    <h1>Активиране на служебна покана</h1>
    <p className={styles.muted}>Поканата се свързва с потвърдения адрес на текущия профил. Ролята идва от одобрената покана, а не от браузъра.</p>
    <form className={styles.form} action={activateInvitationAction}><button className={styles.button} type="submit">Потвърди активирането</button></form>
  </section></AdminFrame>;
}
