import { notFound } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { WORKSPACE_MODULES } from "@/lib/admin/phase07-navigation";
import { AdminFrame, adminStyles as styles } from "../../admin-ui";
import { StatePanel, StatusBadge } from "../../ui/components";
import { FileSelectionFoundation } from "../../ui/file-selection-foundation";

export default async function WorkspaceModulePage({ params }: { params: Promise<{ module: string }> }) {
  const staff = await requireStaffPage("admin:read");
  const { module: slug } = await params;
  const item = WORKSPACE_MODULES.find((module) => module.slug === slug);
  if (!item) notFound();
  if (item.permission !== "admin:read") await requireStaffPage(item.permission);

  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>РАБОТНА ОБЛАСТ</p><h1>{item.title}</h1><p className={styles.muted}>{item.summary}</p></div><StatusBadge tone="planned">{item.phase}</StatusBadge></div>
    <section className={styles.section}>
      <h2>Състояние на модула</h2>
      <div className={styles.plannedBanner}><StatusBadge tone="planned">Предстои</StatusBadge><span>Този маршрут е защитен и подготвен за бъдеща интеграция. Той не чете или променя каталожни записи и не предлага нефункционални действия.</span></div>
      <StatePanel state="not_implemented">Работният процес ще бъде добавен в посочената фаза след одобрение на схемата, разрешенията и тестовете.</StatePanel>
    </section>
    {(slug === "media" || slug === "documents") && <FileSelectionFoundation />}
  </AdminFrame>;
}
