import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, Feedback, adminStyles as styles } from "../../admin-ui";
import { PrivateGalleryPreview } from "../machines/private-gallery-preview";
import { RehearsalForm } from "./rehearsal-form";
import { PublicationForm, RetractionForm } from "./release-forms";
import { PILOT, hasExactPilotMedia, hasExactPilotVersions, isPublishedPilotVersions, hasPublishedPilotMedia, isVerifiedPilotAuthority, pilotPreviewUrl } from "@/services/cloud-catalog/pilot-review";

export const dynamic = "force-dynamic";

export default async function PilotPublicationReviewPage() {
  const access = await requireStaffPage("staff:manage");
  const { client, roles, aal } = access;
  const authority = await client.rpc("phase_foundation_current_authority");
  if (authority.error) redirect("/admin/unavailable");
  if (!isVerifiedPilotAuthority(authority.data, roles, aal)) redirect("/admin/denied");

  // Reads use the verified user session. Mutation buttons delegate to guarded server actions.
  const originals = PILOT.photos.map(photo => photo.originalId);
  const [machine, listing, category, links, derivatives] = await Promise.all([
    client.from("machines").select("id,catalog_number,category_id,row_version,review_status,publication_status,deleted_at").eq("id", PILOT.machineId).maybeSingle(),
    client.from("listings").select("id,machine_id,listing_code,kind,row_version,review_status,publication_status,deleted_at").eq("id", PILOT.listingId).maybeSingle(),
    client.from("categories").select("id,slug,is_active,review_status,publication_status,deleted_at").eq("id", PILOT.categoryId).maybeSingle(),
    client.from("machine_media").select("machine_id,media_id,deleted_at,sort_order,is_main").in("media_id", originals).is("deleted_at", null),
    client.from("media_assets").select("id,original_asset_id,variant_name,media_kind,storage_bucket,mime_type,review_status,processing_status,is_public_approved,deleted_at,width_px,height_px,source_provenance").in("original_asset_id", originals).in("variant_name", ["main", "thumbnail"]).is("deleted_at", null),
  ]);
  if ([machine, listing, category, links, derivatives].some(result => result.error)) redirect("/admin/unavailable");
  const exactVersions = hasExactPilotVersions(machine.data, listing.data, category.data);
  const exactMedia = hasExactPilotMedia(links.data, derivatives.data);
  const ready = exactVersions && exactMedia;
  const publishedVersions = isPublishedPilotVersions(machine.data, listing.data, category.data);
  const published = publishedVersions && hasPublishedPilotMedia(links.data, derivatives.data);

  return <AdminFrame signedIn staff={{ email: access.email, roles }}>
    <nav className={styles.breadcrumbs} aria-label="Навигация">
      <Link href="/admin">Администрация</Link><span aria-hidden="true">/</span><span>Пилотна публикация</span>
    </nav>
    <h1>Пилотна публикация — Compair DLT 0407</h1>
    <p className={styles.muted}>M09-786-S · Компресори · Продажба</p>
    <Feedback ok>PASS — Super Admin · Owner · AAL2. Самоличността и правата са потвърдени от текущата Supabase сесия.</Feedback>

    <section className={styles.section}>
      <h2>Проверка на пилота</h2>
      <dl>
        <dt>Машина и обява</dt><dd>{published && publishedVersions ? `PASS — публикувани, версии ${publishedVersions.machineVersion} / ${publishedVersions.listingVersion}` : exactVersions ? "PASS — чернова, версии 66 / 1" : "STOP — данните или версиите са променени"}</dd>
        <dt>Допустими изображения</dt><dd>{published ? "PASS — 3 публикувани снимки, 6 одобрени производни" : exactMedia ? "PASS — 3 самостоятелни снимки, 6 точни производни" : "STOP — асоциациите или производните са променени"}</dd>
        <dt>Публикуване</dt><dd>{published ? "Публикуван пилот" : "Изисква изрично потвърждение"}</dd>
      </dl>
      {!ready && !published && <Feedback>Не продължавайте, докато несъответствието не бъде проверено.</Feedback>}
      {ready && <Feedback ok>PASS — HF15.4E5: проверена сесия и точен пилот; чернова.</Feedback>}
      <Link className={styles.secondary} href={`/admin/workspace/machines/${PILOT.machineId}`}>Отвори досието на машината</Link>
    </section>

    {published && publishedVersions && <section className={styles.section}>
      <h2>Публикуван пилот</h2>
      <Feedback ok>PASS — Compair е публикуван. Три снимки са разрешени; останалите десет са частни.</Feedback>
      <RetractionForm machineVersion={publishedVersions.machineVersion} listingVersion={publishedVersions.listingVersion} />
    </section>}
    {ready && <section className={styles.section}>
      <h2>Преглед на трите допустими снимки</h2>
      <p className={styles.muted}>Прегледайте и трите изображения в пълен размер. Изберете основна снимка. Останалите 10 наследени изображения остават частни. Цена, наличност и технически характеристики не са въведени.</p>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: 16 }}>
        {PILOT.photos.map((photo) => {
          const src = pilotPreviewUrl(photo.originalId);
          if (!src) return null;
          return <div key={photo.originalId} className={styles.section}>
            <h3>Снимка {photo.sortOrder + 1}</h3>
            <PrivateGalleryPreview src={src} alt={`Compair DLT 0407 — снимка ${photo.sortOrder + 1}`} />
          </div>;
        })}
      </div>
      <RehearsalForm />
      <PublicationForm />
    </section>}
  </AdminFrame>;
}
