import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { StatePanel } from "@/app/admin/ui/components";
import { getBrandingSourceEligibility } from "@/services/media/branding-source";
import { studioPersistenceEnabled } from "@/services/media/studio-version-persistence";
import { MediaStudioClient } from "./studio-client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function MediaStudioPage({ searchParams }: { searchParams: Promise<{ machineId?: string; assetId?: string; mode?: string }> }) {
  const staff = await requireStaffPage("content:draft");
  const { machineId = "", assetId = "", mode = "branded" } = await searchParams;
  if (!machineId || !assetId) return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <h1>Медийно студио</h1>
    <p className={styles.muted}>Изберете конкретна снимка от галерията на машинно досие, за да прегледате оригинала и да създадете частна брандирана версия или временен студиен преглед.</p>
    <StatePanel state="empty">Изходният кадър се избира в досието; снимки и документи не се класифицират автоматично.</StatePanel>
    <p><Link className={styles.secondary} href="/admin/workspace/machines">Отвори машинните досиета</Link></p>
  </AdminFrame>;
  if (!UUID.test(machineId) || !UUID.test(assetId)) notFound();

  const { data: proofRaw, error: proofError } = await staff.client.rpc("phase083_authorized_machine_image_preview", {
    p_machine_id: machineId, p_media_id: assetId, p_variant: "thumbnail",
  }).maybeSingle();
  const proof = proofRaw as unknown as { storage_bucket: string; storage_key: string } | null;
  if (proofError || !proof || proof.storage_bucket !== "machine-images") notFound();

  const [{ data: machine, error: machineError }, { data: association, error: associationError }, { data: source, error: sourceError }, { data: title }] = await Promise.all([
    staff.client.from("machines").select("id,catalog_number,model,publication_status,deleted_at").eq("id", machineId).maybeSingle(),
    staff.client.from("machine_media").select("sort_order").eq("machine_id", machineId).eq("media_id", assetId).is("deleted_at", null).maybeSingle(),
    staff.client.from("media_assets").select("id,variant_name,media_kind,mime_type,sha256,byte_size,original_filename,processing_status,ingest_recovery_status,review_status,width_px,height_px,source_provenance").eq("id", assetId).eq("variant_name", "original").is("deleted_at", null).maybeSingle(),
    staff.client.from("machine_translations").select("title").eq("machine_id", machineId).eq("locale", "bg-BG").maybeSingle(),
  ]);
  if (machineError || associationError || sourceError || !machine || !association || !source || machine.deleted_at) notFound();
  const sourceMetadata = {
    ...source,
    storage_bucket: "media-originals",
    storage_key: "server-authorized",
  };
  const eligibility = getBrandingSourceEligibility(sourceMetadata);
  const machineLabel = title?.title || machine.model || `Машина ${machine.catalog_number}`;
  const returnTo = `/admin/workspace/machines/${machineId}?tab=gallery`;
  const { data: galleryRows } = await staff.client.from("machine_media").select("media_id,sort_order").eq("machine_id", machineId).is("deleted_at", null).order("sort_order", { ascending: true }).order("media_id", { ascending: true });
  const orderedIds = (galleryRows ?? []).map((row) => row.media_id as string);
  const { data: galleryImages } = orderedIds.length
    ? await staff.client.from("media_assets").select("id,original_filename,variant_name,media_kind").in("id", orderedIds).eq("variant_name", "original").eq("media_kind", "image").is("deleted_at", null)
    : { data: [] };
  const galleryImageIds = new Set((galleryImages ?? []).map((row) => row.id as string));
  const photoIds = orderedIds.filter((id) => galleryImageIds.has(id));
  const photos = photoIds.map((id, index) => {
    const image = (galleryImages ?? []).find((row) => row.id === id);
    return { id, label: image?.original_filename ?? `Снимка ${index + 1}`, thumbnailUrl: `/api/admin/media/${encodeURIComponent(id)}/preview?machineId=${encodeURIComponent(machineId)}&variant=thumbnail` };
  });
  const { data: brandedRaw, error: brandedError } = await staff.client.rpc("phase121_list_branded_variants", {
    p_machine_id: machineId, p_source_id: assetId,
  });
  const brandedVariants = (brandedRaw ?? []) as unknown as Array<{
    asset_id: string; settings: { logo_width_percent: number; opacity_percent: number; margin_percent: number } | null;
    width_px: number | null; height_px: number | null; created_at: string; review_status: string;
  }>;
  const existingVariants = brandedVariants.map((variant) => ({
    id: variant.asset_id,
    settings: variant.settings,
    dimensions: variant.width_px && variant.height_px ? `${variant.width_px} × ${variant.height_px} px` : "Размерът не е наличен",
    createdAt: variant.created_at,
    reviewStatus: variant.review_status,
    previewUrl: `/api/admin/media/${assetId}/preview?machineId=${encodeURIComponent(machineId)}&variant=branded&derivativeId=${encodeURIComponent(variant.asset_id)}`,
  }));

  const persistenceConfigured = studioPersistenceEnabled();
  const studioList = persistenceConfigured ? await staff.client.rpc("phase123b3_list_studio_versions", {p_machine_id:machineId,p_source_id:assetId}) : null;
  const studioVersions = ((studioList?.data ?? []) as Array<{asset_id:string;ai_mode:string;preset:string;manual_mask:boolean;created_at:string}>).map(row=>({id:row.asset_id,aiMode:row.ai_mode,preset:row.preset,manualMask:row.manual_mask,createdAt:row.created_at}));
  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <header className={styles.pageHeading}><div><p className={styles.eyebrow}>ПОДГОТОВКА НА СНИМКИ</p><h1>Медийно студио</h1><p className={styles.muted}>{machine.catalog_number} · {machineLabel}</p></div><Link className={styles.secondary} href={returnTo}>Назад към галерията</Link></header>
    {eligibility === "excluded" ? <StatePanel state="permission_denied">Този файл не е допустима машинна снимка за обработка. Оригиналът и останалите медийни доказателства са запазени.</StatePanel> : <MediaStudioClient
      key={`${machineId}:${assetId}`}
      machineId={machineId}
      sourceId={assetId}
      initialMode={mode === "studio" ? "studio" : "branded"}
      machineLabel={machineLabel}
      catalogNumber={machine.catalog_number}
      sourceName={source.original_filename ?? "Избрана машинна снимка"}
      sourceDimensions={source.width_px && source.height_px ? `${source.width_px} × ${source.height_px} px` : "Размерът не е наличен"}
      sourceWidth={source.width_px ?? null}
      sourceHeight={source.height_px ?? null}
      photos={photos}
      sourceUrl={`/api/admin/media-studio/source?machineId=${encodeURIComponent(machineId)}&sourceId=${encodeURIComponent(assetId)}`}
      returnTo={returnTo}
      requiresConfirmation={eligibility === "requires_confirmation"}
      existingVariants={existingVariants}
      existingVariantsUnavailable={Boolean(brandedError)}
      studioPersistenceReady={persistenceConfigured && !studioList?.error}
      studioVersions={studioVersions}
    />}
  </AdminFrame>;
}
