import {createSupabaseServerClient} from "@/lib/supabase/server";
import {dashboardAllowed,requireDashboardAccess} from "@/app/admin/staff/dashboard-access-check";
import {DailyDashboard} from "./ui/daily-dashboard";
import { Suspense } from "react";
import type { StaffContext } from "@/lib/admin/access";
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
    if(access.reason==="forbidden"){
      const client=await createSupabaseServerClient();
      const {data}=await client.rpc("staff_photo_only_current");
      if(data===true)redirect("/admin/workspace/photo-intake");
    }
    const registry = await getStaffAccess("registry:read");
    if (registry.ok) redirect("/admin/workspace/register");
    return <AdminFrame><section className={styles.section}><StatePanel state="permission_denied" /></section></AdminFrame>;
  }

  await requireDashboardAccess(access.context);
  const [tasks,calendar,actions,spaces,catalog,activity]=await Promise.all([
    dashboardAllowed(access.context,"tasks"),dashboardAllowed(access.context,"calendar"),
    dashboardAllowed(access.context,"actions"),dashboardAllowed(access.context,"spaces"),
    dashboardAllowed(access.context,"catalog"),dashboardAllowed(access.context,"activity")
  ]);
  return <AdminFrame signedIn staff={{ email: access.context.email, roles: access.context.roles }}>
    {params.logout === "failed" && <p role="alert" className={styles.muted}><AdminText text="Излизането не беше потвърдено. Сесията може да е активна; опитайте отново чрез бутона „Изход“."/></p>}
    <DailyDashboard roles={access.context.roles} visibility={{tasks,calendar,actions,spaces}}/>
    {(catalog||activity)&&<details className={styles.dashboardStatistics}>
      <summary><AdminText text="Подробна статистика"/></summary>
      {activity&&hasPermission(access.context.roles, "staff:manage") && <ActivityPanel />}
      {catalog&&<Suspense fallback={<section className={styles.section} aria-busy="true"><p role="status"><AdminText text="Зареждане на статистиката…"/></p></section>}>
        <CatalogOverview client={access.context.client}/>
      </Suspense>}
    </details>}
  </AdminFrame>;
}
