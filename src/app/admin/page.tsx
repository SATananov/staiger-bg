import Link from "next/link";
import { getStaffAccess } from "@/lib/admin/access";
import { countDataState, type AdminDataState } from "@/lib/admin/data-state";
import { hasPermission } from "@/lib/admin/permissions";
import { redirect } from "next/navigation";
import { AdminFrame, adminStyles as styles } from "./admin-ui";
import { MetricCard } from "./ui/dashboard-card";
import { StatePanel } from "./ui/components";

async function safeCount(query: PromiseLike<{ count: number | null; error: { code?: string } | null }>): Promise<AdminDataState<number>> {
  try {
    const result = await query;
    return countDataState(result.count, result.error?.code ?? null);
  } catch {
    return { kind: "error" };
  }
}

export default async function AdminHomePage() {
  const access = await getStaffAccess("admin:read");
  if (!access.ok) {
    if (access.reason === "unauthenticated") redirect("/admin/login?expired=1");
    if (access.reason === "not_staff") redirect("/admin/denied");
    if (access.reason === "mfa_required") redirect("/admin/mfa");
    if (access.reason === "unavailable") redirect("/admin/unavailable");
    return <AdminFrame><section className={styles.section}><StatePanel state="permission_denied" /></section></AdminFrame>;
  }

  const client = access.context.client;
  const [machines, rentals, sales, available, machineReview, mediaReview] = await Promise.all([
    safeCount(client.from("machines").select("id", { count: "exact", head: true }).is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "rental").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "sale").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "rental").eq("rental_status", "available").is("deleted_at", null)),
    safeCount(client.from("machines").select("id", { count: "exact", head: true }).eq("review_status", "in_review").is("deleted_at", null)),
    safeCount(client.from("media_assets").select("id", { count: "exact", head: true }).eq("review_status", "in_review")),
  ]);

  return <AdminFrame signedIn staff={{ email: access.context.email, roles: access.context.roles }}>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>СЛУЖЕБНО ТАБЛО</p><h1>Добре дошли</h1><p className={styles.muted}>Актуални обобщения се четат през сесията и RLS на служителя. Историческите източници са отделени от live каталога.</p></div><span className={styles.status}>Достъпът е удостоверен · AAL2</span></div>
    <section aria-labelledby="live-overview-title">
      <h2 className={styles.sectionTitle} id="live-overview-title">Текущи данни на приложението</h2>
      <p className={styles.muted}>Стойностите идват от разрешени заявки към приложните таблици. Нулата означава, че заявката успешно е потвърдила липса на записи.</p>
      <div className={styles.metricGrid}>
        <MetricCard label="Машини" state={machines} />
        <MetricCard label="Оферти за наем" state={rentals} />
        <MetricCard label="Оферти за продажба" state={sales} />
        <MetricCard label="Налични за наем" state={available} />
        <MetricCard label="Машини за преглед" state={machineReview} />
        <MetricCard label="Медии за одобрение" state={mediaReview} />
      </div>
    </section>
    <div className={styles.dashboardColumns}>
      <section className={styles.section}>
        <h2>Продължете работа</h2>
        <div className={styles.quickLinks}>
          <Link className={styles.quickLink} href="/admin/legacy"><strong>Наследен каталог</strong><span>Проверете произхода и готовността на източника</span></Link>
          {hasPermission(access.context.roles, "content:draft") && <Link className={styles.quickLink} href="/admin/workspace/machines"><strong>Досие на машините</strong><span>Отворете подготвения каталоген модул</span></Link>}
          {hasPermission(access.context.roles, "staff:manage") && <Link className={styles.quickLink} href="/admin/staff"><strong>Служители</strong><span>Управление на достъп според Phase 06</span></Link>}
        </div>
      </section>
      <section className={styles.section}>
        <h2>Изчакващи модули</h2>
        <StatePanel state="not_implemented">Административната активност и реалният импорт ще се покажат след одобрени работни потоци. Няма измислени събития или M09 броеве в тези показатели.</StatePanel>
      </section>
    </div>
  </AdminFrame>;
}
