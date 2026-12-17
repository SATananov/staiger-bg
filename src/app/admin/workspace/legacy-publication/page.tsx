import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { isVerifiedPilotAuthority } from "@/services/cloud-catalog/pilot-review";
import { AdminFrame, Feedback, adminStyles as styles } from "../../admin-ui";
import { LegacyRehearsalForm } from "./rehearsal-form";
import { LegacyReleaseForm, LegacyWithdrawalForm } from "./release-forms";
import { legacyReleaseStatus } from "@/services/cloud-catalog/legacy-release";

export const dynamic = "force-dynamic";

export default async function LegacyPublicationReviewPage() {
  const access = await requireStaffPage("staff:manage");
  const { client, roles, aal } = access;
  const authority = await client.rpc("phase_foundation_current_authority");
  if (authority.error) redirect("/admin/unavailable");
  if (!isVerifiedPilotAuthority(authority.data, roles, aal)) redirect("/admin/denied");

  const release = await client.rpc("hf16_legacy_release_status");
  const status = release.error ? null : legacyReleaseStatus(release.data);

  return <AdminFrame signedIn staff={{ email: access.email, roles }}>
    <nav className={styles.breadcrumbs} aria-label="Навигация">
      <Link href="/admin">Администрация</Link><span aria-hidden="true">/</span><span>Наследен каталог</span>
    </nav>
    <h1>Наследен каталог — публикуване</h1>
    <Feedback ok>PASS — Super Admin · Owner · AAL2. Реалната сесия е потвърдена.</Feedback>
    {status === "READY" && <section className={styles.section}>
      <h2>План HF16.2B</h2>
      <p>Провереният архивен план ще бъде пресметнат отново в базата непосредствено преди теста. При различие операцията се прекратява.</p>
      <dl>
        <dt>Обяви след временната публикация</dt><dd>294 — 131 продажби и 163 наеми</dd>
        <dt>Нови галерийни връзки / WebP производни</dt><dd>1 928 / 3 624</dd>
        <dt>Нови обяви с изображения / с фирмено лого вместо снимка</dt><dd>261 / 32</dd>
        <dt>Индивидуално прегледани / некласифицирани архивни връзки</dt><dd>182 / 1 746</dd>
        <dt>Технически характеристики с допустими етикети</dt><dd>1 807 от 1 812 (199 булеви стойности; обновеният публичен изглед ги показва след внедряване на кода)</dd>
      </dl>
      <p>Не се качват или изтриват файлове. Оригинали, известни чертежи, документи, табелки и непотвърдени производни остават частни. Изображенията на SMK 40 са чертежи; машината е предвидена с фирмено лого. Compair не се променя. Две тестови обяви не участват.</p>
      <LegacyRehearsalForm />
    </section>}
    {status === "READY" && <section className={styles.section}>
      <h2>HF16.4 — реална публикация</h2>
      <LegacyReleaseForm />
    </section>}
    {status === "PUBLISHED" && <section className={styles.section}>
      <h2>Публикуван наследен каталог</h2>
      <Feedback ok>PASS — 294 машини и обяви, 131 продажби, 163 наеми, 17 категории, 1 931 галерийни връзки, 3 630 одобрени производни. Състоянието съвпада с точния запис за публикацията.</Feedback>
      <LegacyWithdrawalForm />
    </section>}
    {status === "CHANGED" && <section className={styles.section}><h2>Каталогът е променян след публикацията</h2><p>Записът за HF16.4 е запазен. Масово оттегляне е блокирано, за да не се засегнат последващи промени.</p></section>}
    {status === "WITHDRAWN" && <section className={styles.section}><Feedback ok>HF16.4 е оттеглен. Compair е запазен при оттеглянето. Необходим е нов проверен план за повторна публикация.</Feedback></section>}
    {status === null && <section className={styles.section}><p role="alert">STOP: състоянието на HF16.4 не е потвърдено. Проверете SQL инсталацията. Действията са блокирани.</p></section>}
  </AdminFrame>;
}
