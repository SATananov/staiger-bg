import {GalleryView} from "./gallery-view";
import { ConfirmSubmit } from "@/app/admin/ui/confirm-submit";
import Link from "next/link";
import styles from "@/app/admin/admin.module.css";
import galleryStyles from "@/app/admin/machine-gallery.module.css";
import { StatePanel } from "@/app/admin/ui/components";
import { ImageUploadControl } from "./image-upload-control";
import { PrivateGalleryPreview } from "./private-gallery-preview";
import type { GalleryLightboxItem } from "./private-gallery-preview";
import { ReusableImagePicker } from "./reusable-image-picker";
import { attachExistingMachineImage, classifyStaleMachineImageRecovery, moveMachineGalleryImage, removeMachineImageAssociation, saveMachineImageText, setMachineMainImage, retireUnassociatedMachineImage } from "./actions";
import { isMachineBrandingCandidate, normalizedMediaRole } from "./image-selection";
import type { StaffRole } from "@/lib/admin/permissions";

const locales = [["bg-BG", "Български"], ["en-GB", "English"], ["el-GR", "Ελληνικά"], ["sr-Latn-RS", "Srpski"]] as const;
type Asset = { id: string; original_filename: string | null; mime_type: string | null; sha256?: string | null; review_status: string; processing_status: string; ingest_recovery_status?: string; width_px: number | null; height_px: number | null; source_provenance?: Record<string, unknown> | null };
type GalleryImage = { media_id: string; sort_order: number; is_main: boolean; alt_text_by_locale: Record<string, string>; caption_by_locale: Record<string, string>; asset: Asset | null };
type ReusableImage = { asset_id: string; original_filename: string; label: string; provisional: boolean; review_status: string; processing_status: string; width_px: number | null; height_px: number | null };
type OrphanImage = { asset_id: string; original_filename: string; processing_status: string; ingest_recovery_status: string; created_at: string };

function classificationLabel(asset: Asset | null) {
  const role = String(asset?.source_provenance?.source_media_classification ?? asset?.source_provenance?.content_role ?? "unclassified").toLowerCase().replaceAll("-", "_");
  const sourceUrl = String(asset?.source_provenance?.source_url ?? "").toLowerCase();
  if (["machine_photo", "machine_photograph", "full_machine_photo", "equipment_photo"].includes(role)) return "Снимка на машина";
  if (["detail_photo", "detail_photograph", "component_photo", "closeup"].includes(role)) return "Детайлна снимка";
  if (["technical_diagram", "diagram", "schematic", "technical_drawing", "load_chart"].includes(role)) return "Техническа схема";
  if (/(diagram|diagr|schem|load[-_ ]?chart|tovarna[-_ ]?tablitsa)/i.test(sourceUrl)) return "Техническа схема";
  return "Неопределен вид · преглед от администратор";
}
function statusLabel(status: string) {
  return ({ queued: "Изчаква обработка", processing: "Обработва се", review: "Обработена · чака преглед", ready: "Готова", failed: "Обработката не завърши", draft: "Чернова", in_review: "За преглед", approved: "Одобрена", rejected: "Отхвърлена", upload_pending: "Качването не е потвърдено", source_outcome_unknown: "Резултатът в хранилището е неизвестен", source_preserved: "Оригиналът е запазен · обработката изисква проверка", derivatives_incomplete: "Оригиналът е запазен · визуализациите са непълни" } as Record<string, string>)[status] ?? status;
}

export function MachineGalleryManager({ machineId, rowVersion, images, reusableImages, orphanImages, canRetire, editable, loadUnavailable, feedback, machineLabel = "Машина", userId = "", roles = [] }: {
  machineId: string; rowVersion: number; images: GalleryImage[]; reusableImages: ReusableImage[]; orphanImages: OrphanImage[]; canRetire: boolean; editable: boolean; loadUnavailable: boolean; feedback?: string;
  machineLabel?: string; userId?: string; roles?: StaffRole[];
}) {
  const message = feedback === "conflict" ? "Досието се промени паралелно. Обновете страницата и опитайте отново."
    : feedback === "revision_required" ? "Публикуваните изображения изискват одобрена редакция."
    : feedback === "details" ? "Алтернативният текст и описанията са записани."
    : feedback === "main" ? "Основното изображение е променено."
    : feedback === "reordered" ? "Редът в галерията е записан."
    : feedback === "added" ? "Изображението е свързано с галерията."
    : feedback === "removed" ? "Връзката е премахната. Оригиналният файл е запазен."
    : feedback === "media_denied" ? "Това изображение не е достъпно за вашата роля."
    : feedback === "foreign_main" ? "Редакторът не може да замени основно изображение, качено от друг служител."
    : feedback === "gallery_limit" ? "Галерията е достигнала ограничението от 200 изображения."
    : feedback === "classified" ? "Изчакващ запис е маркиран за проверка; състоянието на Storage остава неизвестно, докато не бъде проверено."
    : feedback === "stale_recovery" ? "Записът още не е изчаквал 15 минути или вече е приключен. Статусът не е променен."
    : feedback === "media_operation_failed" ? "Операцията не завърши. Проверете статуса и опитайте отново."
    : feedback === "retired" ? "Непълният оригинал е маркиран за контролирано разчистване; файлът не е изтрит от хранилището."
    : null;

  const previewItems: GalleryLightboxItem[] = images.flatMap((image, index) => {
    const asset = image.asset;
    if (!asset || asset.ingest_recovery_status !== "ready" || !["ready", "review"].includes(asset.processing_status)) return [];
    const previewIndex = images.slice(0, index + 1).filter((candidate) => candidate.asset?.ingest_recovery_status === "ready" && ["ready", "review"].includes(candidate.asset.processing_status)).length;
    const caption = `${machineLabel} — Снимка ${previewIndex} от ${images.filter((candidate) => candidate.asset?.ingest_recovery_status === "ready" && ["ready", "review"].includes(candidate.asset.processing_status)).length}`;
    const alt = image.alt_text_by_locale?.["bg-BG"] || caption;
    return [{
      src: `/api/admin/media/${image.media_id}/preview?machineId=${machineId}&variant=thumbnail`,
      alt,
      caption,
      filename: asset.original_filename ?? "Име на източника не е налично",
      id: image.media_id,
    }];
  });

  return <section className={styles.section + " " + galleryStyles.root}>
    <h2>Галерия с изображения</h2>
    {message && <StatePanel state={feedback === "conflict" ? "error" : "ready"}>{message}</StatePanel>}
    {loadUnavailable ? <StatePanel state="unavailable">Галерията или наличните изображения не са достъпни.</StatePanel> : <>
      {images.length === 0 ? <StatePanel state="empty">Няма изображения, достъпни за тази роля.</StatePanel> : <GalleryView><div className="machine-gallery-grid">
        {images.map((image, index) => {
          const asset = image.asset;
          const fileName = asset?.original_filename ?? image.media_id;
          const altBg = image.alt_text_by_locale?.["bg-BG"] ?? "";
          const lightboxIndex = previewItems.findIndex((item) => item.id === image.media_id);
          const caption = lightboxIndex >= 0 ? previewItems[lightboxIndex]!.caption : `${machineLabel} — Снимка ${index + 1} от ${images.length}`;
          const canPreview = Boolean(asset?.ingest_recovery_status === "ready" && ["ready", "review"].includes(asset.processing_status));
          const canBrand = Boolean(asset && canPreview && isMachineBrandingCandidate({
            id: asset.id, isMain: image.is_main, reviewStatus: asset.review_status, role: normalizedMediaRole(asset.source_provenance) ?? null,
            filename: asset.original_filename, mimeType: asset.mime_type, ingestStatus: asset.ingest_recovery_status ?? null, processingStatus: asset.processing_status,
          }) && (roles.some((role) => role === "owner" || role === "admin") || (editable && roles.includes("editor") && asset.source_provenance?.uploaded_by === userId)));
          return <article className="machine-gallery-card" key={image.media_id}>
            <div className="machine-gallery-card__preview">
              {canPreview && lightboxIndex >= 0 ? <PrivateGalleryPreview src={previewItems[lightboxIndex]!.src} alt={altBg || caption} items={previewItems} itemIndex={lightboxIndex}/> : <span>{statusLabel(asset?.ingest_recovery_status ?? asset?.processing_status ?? "unavailable")}</span>}
              {image.is_main && <span className="machine-gallery-card__main">{classificationLabel(asset) === "Снимка на машина" ? "Основно" : "Основно · преглед"}</span>}
            </div>
            <div className="machine-gallery-card__body">
              <strong className={styles.galleryHumanLabel}>{image.is_main ? "Основна снимка" : `Изображение ${String(index + 1).padStart(2, "0")}`} · {classificationLabel(asset)}</strong>
              <details className={styles.galleryTechnicalDetails}><summary>Име на източника и идентификатор</summary><p>{fileName}{images.filter((row) => row.asset?.original_filename === fileName).length > 1 ? ` · повтаря се ${images.filter((row) => row.asset?.original_filename === fileName).length} пъти в това досие` : ""}</p><code>{image.media_id}</code>{asset?.sha256 && <code>SHA-256 · {asset.sha256}</code>}</details>
              <p>{statusLabel(asset?.processing_status ?? "unavailable")} · {statusLabel(asset?.review_status ?? "unavailable")}</p>
              
              {asset?.width_px && asset.height_px && <p>{asset.width_px} × {asset.height_px} px</p>}
              {canBrand && <Link className={styles.secondary + " gallery-process-link"} href={`/admin/workspace/media-studio?machineId=${encodeURIComponent(machineId)}&assetId=${encodeURIComponent(image.media_id)}`}>Обработи снимката</Link>}
              {editable && <>
                <div className="machine-gallery-card__actions">
                  <form action={moveMachineGalleryImage}>
                    <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/><input type="hidden" name="mediaId" value={image.media_id}/><input type="hidden" name="direction" value="up"/>
                    {images.map((row) => <input type="hidden" name="galleryOrderId" value={row.media_id} key={row.media_id}/>)}
                    <button className={styles.secondary} disabled={index === 0} aria-label={`Премести ${fileName} нагоре`}>↑</button>
                  </form>
                  <form action={moveMachineGalleryImage}>
                    <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/><input type="hidden" name="mediaId" value={image.media_id}/><input type="hidden" name="direction" value="down"/>
                    {images.map((row) => <input type="hidden" name="galleryOrderId" value={row.media_id} key={row.media_id}/>)}
                    <button className={styles.secondary} disabled={index === images.length - 1} aria-label={`Премести ${fileName} надолу`}>↓</button>
                  </form>
                  {!image.is_main && <form action={setMachineMainImage}><input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/><input type="hidden" name="mediaId" value={image.media_id}/><button className={styles.secondary}>Задай основно</button></form>}
                  <form action={removeMachineImageAssociation}><input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/><input type="hidden" name="mediaId" value={image.media_id}/><ConfirmSubmit className={styles.secondary} message="Да се премахне ли снимката от това досие? Оригиналът се запазва.">Премахни снимката от досието</ConfirmSubmit></form>
                </div>
                <details><summary>Алтернативен текст и описание</summary><form action={saveMachineImageText} className={styles.form}>
                  <input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="rowVersion" value={rowVersion}/><input type="hidden" name="mediaId" value={image.media_id}/>
                  <div className="machine-gallery-translations">{locales.map(([locale, label]) => <div key={locale}>
                    <label className={styles.field}>Алтернативен текст · {label}<input className={styles.control} name={`alt_${locale}`} maxLength={500} defaultValue={image.alt_text_by_locale?.[locale] ?? ""}/></label>
                    <label className={styles.field}>Описание · {label}<textarea className={styles.control} name={`caption_${locale}`} maxLength={2000} rows={2} defaultValue={image.caption_by_locale?.[locale] ?? ""}/></label>
                  </div>)}</div>
                  <button className={styles.secondary}>Запази текст</button>
                </form></details>
              </>}
            </div>
          </article>;
        })}
      </div></GalleryView>}
      {editable ? <>
        {orphanImages.length > 0 && <div><h3>Изображения за възстановяване или преглед</h3><p className={styles.muted}>Състоянието в хранилището се показва отделно. След 15 минути Owner или Administrator може да маркира изоставен опит за проверка. Потвърдено неуспешни, неприкачени записи могат да бъдат оттеглени без изтриване на Storage обекта.</p><ul>{orphanImages.map((asset) => {const canRetireAsset=canRetire&&asset.processing_status==="failed"&&["source_outcome_unknown","source_preserved","derivatives_incomplete"].includes(asset.ingest_recovery_status);const canClassify=canRetire&&["queued","processing"].includes(asset.processing_status);return <li key={asset.asset_id}>{asset.original_filename} · {statusLabel(asset.ingest_recovery_status)} · {statusLabel(asset.processing_status)} · {asset.asset_id}{canClassify && <form action={classifyStaleMachineImageRecovery} className={styles.actions}><input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="mediaId" value={asset.asset_id}/><button className={styles.secondary}>Маркирай изчакващия опит за проверка</button></form>}{canRetireAsset && <form action={retireUnassociatedMachineImage} className={styles.actions}><input type="hidden" name="machineId" value={machineId}/><input type="hidden" name="mediaId" value={asset.asset_id}/><button className={styles.secondary}>Оттегли метаданните без изтриване на файла</button></form>}</li>})}</ul></div>}
        <ImageUploadControl machineId={machineId}/>
        <h3>Свържи съществуващо изображение</h3>
        {reusableImages.length === 0 ? <p className={styles.muted}>Няма други обработени изображения, достъпни за тази роля.</p> : <ReusableImagePicker machineId={machineId} rowVersion={rowVersion} images={reusableImages} attachAction={attachExistingMachineImage}/>}
      </> : <p className={styles.muted}>Публикуваните изображения се управляват чрез одобрена редакция; тук са само за преглед.</p>}
      <p className={styles.muted}>Премахването засяга само връзката с това досие. Оригиналът и останалите му връзки се запазват. Не се публикуват оригинали; прегледът използва краткоживееща връзка към WebP миниатюра. Съществуващият одобрен воден знак е само за презентация и не променя качения оригинал.</p>
    </>}
  </section>;
}
