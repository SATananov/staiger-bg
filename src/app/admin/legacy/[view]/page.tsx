import { notFound } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { LEGACY_VIEWS } from "@/lib/admin/phase07-navigation";
import { AdminFrame, adminStyles as styles } from "../../admin-ui";
import { StatePanel, StatusBadge } from "../../ui/components";

export default async function LegacyReviewViewPage({ params }: { params: Promise<{ view: string }> }) {
  const staff = await requireStaffPage("admin:read");
  const { view } = await params;
  const item = LEGACY_VIEWS.find((candidate) => candidate.slug === view);
  if (!item) notFound();
  if (item.permission !== "admin:read") await requireStaffPage(item.permission);

  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>LEGACY IMPORT CENTER</p><h1>{item.title}</h1><p className={styles.muted}>{item.summary}</p></div><StatusBadge tone="planned">FOUNDATION</StatusBadge></div>
    <section className={styles.section}>
      <div className={styles.plannedBanner}><StatusBadge tone="planned">Неактивно</StatusBadge><span>Този преглед е интеграционна основа. Данните не се зареждат от legacy архива и няма промяна към целева база.</span></div>
      <StatePanel state="not_implemented">Реални записи ще се показват след PHASE 08, одобрен M10-PILOT план и отделна авторизация за DEV изпълнение.</StatePanel>
    </section>
    <section className={styles.section}><h2>Инварианти</h2><ul className={styles.checkList}><li>Изходният ID и произходът остават проследими.</li><li>Неизвестните стойности остават неизвестни.</li><li>Кандидатите за дубликати изискват човешко решение.</li><li>Импортът не одобрява и не публикува.</li></ul></section>
  </AdminFrame>;
}
