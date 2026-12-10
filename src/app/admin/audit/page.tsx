import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "../admin-ui";
import { StatePanel, StatusBadge } from "../ui/components";

export default async function AuditHistoryPage() {
  const staff = await requireStaffPage("staff:manage");
  if (!staff.roles.includes("owner")) return <AdminFrame><section className={styles.section}><StatePanel state="permission_denied" /></section></AdminFrame>;
  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>СИСТЕМНА АДМИНИСТРАЦИЯ</p><h1>Одитна история</h1><p className={styles.muted}>Данните за одит се пазят според съществуващата PHASE 04/06 архитектура.</p></div><StatusBadge tone="planned">OWNER ONLY</StatusBadge></div>
    <section className={styles.section}><StatePanel state="not_implemented">Няма разрешен owner-only read endpoint за одитния журнал в текущата схема на приложението. Няма заявка към private schema от този интерфейс; преди показване е нужна отделна проверка на RLS и експониран API contract.</StatePanel></section>
  </AdminFrame>;
}
