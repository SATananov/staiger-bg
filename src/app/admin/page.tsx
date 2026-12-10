import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { hasPermission } from "@/lib/admin/permissions";
import { AdminFrame, adminStyles as styles } from "./admin-ui";

export default async function AdminHomePage() {
  const staff = await requireStaffPage("admin:read");
  return <AdminFrame signedIn>
    <section className={styles.card}>
      <p className={styles.status}>ДОСТЪПЪТ Е УДОСТОВЕРЕН · MFA AAL2</p>
      <h1>Служебна зона</h1>
      <p className={styles.muted}>Влязъл профил: {staff.email || "служител"}</p>
      <p className={styles.muted}>Роли: {staff.roles.join(", ")}</p>
      <div className={styles.grid}>
        {hasPermission(staff.roles, "content:draft") && <section className={styles.section}><h2>Подготовка на съдържание</h2><p className={styles.muted}>Редактирането и записът остават под сървърна и RLS проверка.</p></section>}
        {hasPermission(staff.roles, "content:publish") && <section className={styles.section}><h2>Публикации</h2><p className={styles.muted}>Публикуването се разрешава само за администратор или собственик и след MFA.</p></section>}
        {staff.roles.includes("owner") && <section className={styles.section}><h2>Управление на достъпа</h2><p className={styles.muted}>Покани, роли, спиране и възстановяване на служебни профили.</p><Link className={styles.secondary} href="/admin/staff">Отвори служители</Link></section>}
      </div>
    </section>
  </AdminFrame>;
}
