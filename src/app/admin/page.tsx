import {DashboardRentalAccess} from "./ui/dashboard-rental-access";
import { Suspense } from "react";
import type { StaffContext } from "@/lib/admin/access";
import {DashboardWorkspaces} from "./ui/dashboard-workspaces";
import {AdminText} from "@/lib/admin/admin-locale-context";
import Link from "next/link";
import { getStaffAccess } from "@/lib/admin/access";
import { countDataState, type AdminDataState } from "@/lib/admin/data-state";
import { hasPermission } from "@/lib/admin/permissions";
import { redirect } from "next/navigation";
import { AdminFrame, adminStyles as styles } from "./admin-ui";
import { ActivityPanel } from "./ui/activity-panel";
import { MetricCard } from "./ui/dashboard-card";
import { StatePanel } from "./ui/components";
import { parseStaffLocale } from "@/lib/admin/staff-locale";

function MetricLink({ href, children }: { href: string; children: React.ReactNode }) { return <Link prefetch={false} className={styles.metricLink} href={href}>{children}</Link>; }

async function safeCount(query: PromiseLike<{ count: number | null; error: { code?: string } | null }>): Promise<AdminDataState<number>> {
  try {
    const result = await query;
    return countDataState(result.count, result.error?.code ?? null);
  } catch {
    return { kind: "error" };
  }
}
function sumCounts(a: AdminDataState<number>, b: AdminDataState<number>): AdminDataState<number> {
  return a.kind === "ready" && b.kind === "ready" ? { kind: "ready", value: a.value + b.value } : { kind: "error" };
}

async function CatalogOverview({client}: {client: StaffContext["client"]}) {
  const [machines, legacyMachines, otherMachines, rentals, sales, availableRental, availableSale, unknownRental, unknownSale, machineReview, draftMachines, publishedMachines, draftSaleListings, draftRentalListings, publishedSaleListings, publishedRentalListings, mediaReview] = await Promise.all([
    safeCount(client.from("machines").select("id", { count: "exact", head: true }).is("deleted_at", null)),
    safeCount(client.from("machines").select("id", { count: "exact", head: true }).like("catalog_number", "M09-%").is("deleted_at", null)),
    safeCount(client.from("machines").select("id", { count: "exact", head: true }).not("catalog_number", "like", "M09-%").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "rental").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "sale").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "rental").eq("rental_status", "available").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "sale").eq("sale_status", "available").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "rental").eq("rental_status", "unknown").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "sale").eq("sale_status", "unknown").is("deleted_at", null)),
    safeCount(client.from("machines").select("id", { count: "exact", head: true }).eq("review_status", "in_review").is("deleted_at", null)),
    safeCount(client.from("machines").select("id", { count: "exact", head: true }).eq("publication_status", "draft").is("deleted_at", null)),
    safeCount(client.from("machines").select("id", { count: "exact", head: true }).eq("publication_status", "published").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "sale").eq("publication_status", "draft").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "rental").eq("publication_status", "draft").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "sale").eq("publication_status", "published").is("deleted_at", null)),
    safeCount(client.from("listings").select("id", { count: "exact", head: true }).eq("kind", "rental").eq("publication_status", "published").is("deleted_at", null)),
    safeCount(client.from("media_assets").select("id", { count: "exact", head: true }).eq("media_kind", "image").eq("review_status", "in_review")),
  ]);
  return <>
    <section aria-labelledby="live-overview-title">
      <h2 className={styles.sectionTitle} id="live-overview-title"><AdminText text="Общ преглед на каталога"/></h2>
      <p className={styles.muted}><AdminText text="Неизвестната наличност е отделна от потвърдена наличност. Историческите импортни записи се преглеждат през „Наследен каталог“."/></p>
      <div className={styles.metricGrid}>
        <MetricLink href="/admin/workspace/machines"><MetricCard label="Машинни досиета · всички" state={machines} /></MetricLink>
        <MetricLink href="/admin/workspace/machines?source=m09"><MetricCard label="Досиета от предишния каталог" state={legacyMachines} /></MetricLink>
        <MetricLink href="/admin/workspace/machines?source=other"><MetricCard label="Други машинни досиета" state={otherMachines} /></MetricLink>
        <MetricLink href="/admin/workspace/sales"><MetricCard label="Оферти за продажба" state={sales} /></MetricLink>
        <MetricLink href="/admin/workspace/rentals"><MetricCard label="Оферти за наем" state={rentals} /></MetricLink>
        <MetricLink href="/admin/workspace/machines?publication=draft"><MetricCard label="Машинни чернови" state={draftMachines} /></MetricLink>
        <MetricLink href="/admin/workspace/sales?publication=draft"><MetricCard label="Чернови на продажби" state={draftSaleListings} /></MetricLink>
        <MetricLink href="/admin/workspace/rentals?publication=draft"><MetricCard label="Чернови наеми" state={draftRentalListings} /></MetricLink>
        <MetricLink href="/admin/workspace/machines?state=in_review"><MetricCard label="За преглед" state={machineReview} /></MetricLink>
        <MetricLink href="/admin/workspace/machines?publication=published"><MetricCard label="Публикувани машини" state={publishedMachines} /></MetricLink>
        <MetricLink href="/admin/workspace/sales?publication=published"><MetricCard label="Публикувани продажби" state={publishedSaleListings} /></MetricLink>
        <MetricLink href="/admin/workspace/rentals?publication=published"><MetricCard label="Публикувани наеми" state={publishedRentalListings} /></MetricLink>
        <MetricLink href="/admin/workspace/availability?status=available"><MetricCard label="Потвърдени като налични" state={sumCounts(availableRental, availableSale)} /></MetricLink>
        <MetricLink href="/admin/workspace/availability?status=unknown"><MetricCard label="Наличност неизвестна" state={sumCounts(unknownRental, unknownSale)} /></MetricLink>
        <MetricLink href="/admin/workspace/media?state=in_review"><MetricCard label="Медии за преглед" state={mediaReview} /></MetricLink>
      </div>
    </section>
  </>;
}

export default async function AdminHomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const locale = parseStaffLocale(params.lang);
  const languageQuery = locale ? `?lang=${locale}` : "";
  const access = await getStaffAccess("admin:read");
  if (!access.ok) {
    if (access.reason === "unauthenticated") redirect(`/admin/login${languageQuery}`);
    if (access.reason === "not_staff") redirect("/admin/denied");
    if (access.reason === "mfa_required") redirect(`/admin/mfa${languageQuery}`);
    if (access.reason === "unavailable") redirect("/admin/unavailable");
    const registry = await getStaffAccess("registry:read");
    if (registry.ok) redirect("/admin/workspace/register");
    return <AdminFrame><section className={styles.section}><StatePanel state="permission_denied" /></section></AdminFrame>;
  }

  return <AdminFrame signedIn staff={{ email: access.context.email, roles: access.context.roles }}>
    {params.logout === "failed" && <p role="alert" className={styles.muted}><AdminText text="Излизането не беше потвърдено. Сесията може да е активна; опитайте отново чрез бутона „Изход“."/></p>}
    <div className={styles.pageHeading}><div><h1><AdminText text="Табло"/></h1><p className={styles.muted}><AdminText text="Общ преглед на машините, офертите и дейността."/></p></div><span className={styles.status}><AdminText text="Достъпът е удостоверен"/></span></div>
    {hasPermission(access.context.roles, "customers:manage") && <DashboardRentalAccess />}
    <section className={styles.dashboardV2Actions} aria-label="Бързи действия">
      <h2><AdminText text="Бързи действия"/></h2>
      <div className={styles.dashboardV2ActionGrid}>
        {hasPermission(access.context.roles, "content:draft") &&
          <Link prefetch={false} href="/admin/workspace/machines/new">
            <AdminText text="Нова машина"/>
          </Link>}
        {hasPermission(access.context.roles, "customers:manage") && <>
          <Link prefetch={false} href="/admin/workspace/customers/new">
            <AdminText text="Нов клиент"/>
          </Link>
          <Link prefetch={false} href="/admin/workspace/client-quotes/new">
            <AdminText text="Нова оферта"/>
          </Link>
        </>}
        {hasPermission(access.context.roles, "admin:read") &&
          <Link prefetch={false} href="/admin/workspace/documents">
            <AdminText text="Документи"/>
          </Link>}
      </div>
    </section>
    <DashboardWorkspaces roles={access.context.roles}/>
    {hasPermission(access.context.roles, "staff:manage") && <ActivityPanel />}
    <details className={styles.dashboardStatistics}>
      <summary><AdminText text="Подробна статистика"/></summary>
    <Suspense fallback={<section className={styles.section} aria-busy="true"><p role="status">Зареждане на статистиката…</p></section>}>
      <CatalogOverview client={access.context.client}/>
    </Suspense>
    <div className={styles.dashboardColumns}>
      <section className={styles.section}>
          <h2><AdminText text="Бързи действия"/></h2>
        <div className={styles.quickLinks}>
          {hasPermission(access.context.roles, "content:draft") && <Link prefetch={false} className={styles.quickLink} href="/admin/workspace/machines/new"><strong><AdminText text="Нова машина"/></strong><span><AdminText text="Създайте машинно досие"/></span></Link>}
          <Link prefetch={false} className={styles.quickLink} href="/admin/workspace/sales"><strong><AdminText text="Продажби"/></strong><span><AdminText text="Прегледайте и управлявайте офертите"/></span></Link>
          <Link prefetch={false} className={styles.quickLink} href="/admin/workspace/rentals"><strong><AdminText text="Под наем"/></strong><span><AdminText text="Прегледайте и управлявайте офертите"/></span></Link>
          {hasPermission(access.context.roles, "admin:read") && <Link prefetch={false} className={styles.quickLink} href="/admin/workspace/documents"><strong><AdminText text="Добавяне на документ"/></strong><span><AdminText text="Отворете библиотеката и качете PDF"/></span></Link>}
        </div>
      </section>
      <section className={styles.section}>
          <h2><AdminText text="Източници на каталога"/></h2>
          <StatePanel state="ready"><AdminText text="Тестовите и наследените данни остават достъпни през отделните работни области; този общ преглед не представя исторически стойности като потвърдени текущи данни."/></StatePanel>
      </section>
    </div>


    </details>
  </AdminFrame>;
}
