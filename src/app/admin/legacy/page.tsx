import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "../admin-ui";
import { DataTable, StatePanel, StatusBadge } from "../ui/components";

const sourceMetrics = [
  { id: "listings", label: "Изходни оферти", value: "388", detail: "163 наем · 225 продажба" },
  { id: "categories", label: "Категории", value: "25 изходни / 18 нормализирани", detail: "Историческо съответствие, не live инвентар" },
  { id: "media", label: "Медийни активи", value: "3 281", detail: "3 274 изображения · 7 PDF документа" },
  { id: "references", label: "Медийни връзки", value: "3 481", detail: "Изходни препратки към активи" },
  { id: "specs", label: "Спецификации", value: "2 921", detail: "Изходни редове; не са потвърдени текущи стойности" },
  { id: "staging", label: "Релационен staging", value: "36 таблици / 63 383 реда", detail: "M09 типизиран staging dataset" },
];

export default async function LegacyImportOverviewPage() {
  const staff = await requireStaffPage("admin:read");
  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>ИЗТОЧНИК НА НАСЛЕДЕН КАТАЛОГ</p><h1>Център за legacy импорт</h1><p className={styles.muted}>Подготвителен интерфейс за future M10. M09 не се копира в приложния source repository.</p></div><StatusBadge tone="ready">M09 FINAL LOCKED</StatusBadge></div>
    <div className={styles.sourceCallout}>
      <p><strong>Източников checkpoint:</strong> STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip</p>
      <p><strong>SHA-256:</strong> <code className={styles.hash}>3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d</code></p>
      <p className={styles.muted}>Архивът е проверен read-only спрямо посочения digest; вътрешният manifest отбелязва M09_FINAL_LOCKED и 4 345 файла в проектния inventory. Тук не се показват редове от набора.</p>
    </div>
    <section className={styles.section}>
      <h2>Исторически метрики на M09</h2>
      <StatePanel state="not_implemented">Това са характеристики на архивирания източник, не текущи машини, цени, наличности, одобрения или публикации.</StatePanel>
      <DataTable rows={sourceMetrics} getRowKey={(row) => row.id} caption="Проверени исторически метрики на M09" columns={[
        { key: "label", label: "Показател", render: (row) => row.label },
        { key: "value", label: "Източникова стойност", render: (row) => <strong>{row.value}</strong> },
        { key: "detail", label: "Бележка", render: (row) => row.detail },
      ]} />
    </section>
    <div className={styles.dashboardColumns}>
      <section className={styles.section}><h2>Готовност за импорт</h2><StatePanel state="not_implemented">M10-PILOT не е изпълнен. Няма импортирани записи, active import batches или приложение към Supabase DEV от PHASE 07.</StatePanel></section>
      <section className={styles.section}><h2>Безопасност и преглед</h2><ul className={styles.checkList}><li>Физическите идентичности не се сливат автоматично.</li><li>Историческите цени и наличности не се представят като текущи.</li><li>Медии и записи остават непубликувани до изрично човешко одобрение.</li></ul></section>
    </div>
  </AdminFrame>;
}
