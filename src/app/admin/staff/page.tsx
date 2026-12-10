import { redirect } from "next/navigation";
import { getStaffAccess } from "@/lib/admin/access";
import { AdminFrame, Feedback, adminStyles as styles } from "../admin-ui";
import { cancelInvitationAction, changeStaffRoleAction, inviteStaffAction, setStaffSuspendedAction } from "../actions";

type StaffRow = { user_id: string; display_name: string | null; roles: Array<"owner" | "admin" | "editor">; disabled_at: string | null };

export default async function StaffManagementPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const access = await getStaffAccess("staff:manage");
  if (!access.ok || access.context.aal !== "aal2" || !access.context.roles.includes("owner")) {
    if (!access.ok && access.reason === "unauthenticated") redirect("/admin/login?expired=1");
    if (!access.ok && access.reason === "unavailable") redirect("/admin/unavailable");
    if (access.ok && access.context.aal !== "aal2") redirect("/admin/mfa");
    redirect("/admin/denied");
  }
  const params = await searchParams;
  const [{ data, error }, { data: invitationRows, error: inviteError }] = await Promise.all([
    access.context.client.rpc("phase06_owner_staff_list"),
    access.context.client.rpc("phase06_owner_invitation_list"),
  ]);
  if (error || inviteError) redirect("/admin/unavailable");
  const staff = (data ?? []) as StaffRow[];
  const invitations = (invitationRows ?? []) as Array<{ invitation_id: string; email: string; requested_role: string; status: string; expires_at: string }>;
  return <AdminFrame signedIn>
    <h1>Управление на служителите</h1>
    <p className={styles.muted}>Само собственик с потвърден TOTP MFA може да кани служители, задава роли или спира достъп.</p>
    {params.invite === "sent" && <Feedback ok>Заявката е обработена. Ако поканата може да бъде изпратена, получателят ще получи защитена връзка.</Feedback>}
    {params.invite === "pending" && <Feedback>Поканата е изпратена, но записът за доставка не е потвърден. Поканата остава неактивна до проверка от собственик.</Feedback>}
    {params.invite === "error" && <Feedback>Поканата не беше подготвена. Проверете адреса и състоянието на служебния профил.</Feedback>}
    {params.change === "ok" && <Feedback ok>Промяната е приложена към базовите права. RLS използва актуалните роли при всяка операция.</Feedback>}
    {params.change === "error" && <Feedback>Промяната е отказана. Проверете целевия профил и дали остава поне един активен собственик.</Feedback>}
    <section className={styles.section}>
      <h2>Покана за служител</h2>
      <p className={styles.muted}>Поканата е валидна 7 дни. Ролята се задава от собственика и се активира само след потвърждение на адреса.</p>
      <form className={styles.form} action={inviteStaffAction}>
        <label className={styles.field}>Служебен имейл<input name="email" type="email" maxLength={254} required /></label>
        <label className={styles.field}>Роля<select name="role" defaultValue="editor"><option value="editor">Редактор</option><option value="admin">Администратор</option><option value="owner">Собственик</option></select></label>
        <button className={styles.button} type="submit">Изпрати покана</button>
      </form>
      {invitations.length > 0 && <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Имейл</th><th>Роля</th><th>Състояние</th><th>Изтича</th><th></th></tr></thead><tbody>
        {invitations.map((invite) => <tr key={invite.invitation_id}><td>{invite.email}</td><td>{invite.requested_role}</td><td>{invite.status === "sent" ? "изпратена" : "изпращането не е потвърдено"}</td><td>{new Date(invite.expires_at).toLocaleString("bg-BG", { timeZone: "Europe/Sofia" })}</td><td><form action={cancelInvitationAction}><input type="hidden" name="invitationId" value={invite.invitation_id} /><button type="submit">Отмени</button></form></td></tr>)}
      </tbody></table></div>}
    </section>
    <section className={styles.section}>
      <h2>Активни и спрени профили</h2>
      {staff.length === 0 ? <p className={styles.muted}>Няма профили в служебния регистър.</p> : <div className={styles.tableWrap}>
        <table className={styles.table}><thead><tr><th>Профил UUID</th><th>Име</th><th>Роли</th><th>Състояние</th><th>Промяна</th></tr></thead><tbody>
          {staff.map((row) => <tr key={row.user_id}>
            <td><code>{row.user_id}</code></td><td>{row.display_name || "—"}</td>
            <td>{row.roles.length ? row.roles.join(", ") : "без роля"}</td><td>{row.disabled_at ? "спрян" : "активен"}</td>
            <td><div className={styles.actions}>
              <form action={changeStaffRoleAction}>
                <input type="hidden" name="userId" value={row.user_id} />
                <label className={styles.srOnly} htmlFor={`role-${row.user_id}`}>Роля за промяна</label>
                <select id={`role-${row.user_id}`} name="role" defaultValue="editor"><option value="editor">Редактор</option><option value="admin">Администратор</option><option value="owner">Собственик</option></select>
                <button name="grant" value="true" type="submit">Дай</button><button name="grant" value="false" type="submit">Отнеми</button>
              </form>
              <form action={setStaffSuspendedAction}><input type="hidden" name="userId" value={row.user_id} /><button name="suspended" value={row.disabled_at ? "false" : "true"} type="submit">{row.disabled_at ? "Възстанови" : "Спри достъп"}</button></form>
            </div></td>
          </tr>)}
        </tbody></table>
      </div>}
    </section>
  </AdminFrame>;
}
