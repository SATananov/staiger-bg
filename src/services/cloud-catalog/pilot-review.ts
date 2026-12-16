// HF15.4E5: exact Compair pilot and explicit reviewed release.
export const PILOT = {
  machineId: "002565cd-5d1a-432c-9ca2-6f6b18b3fa1d",
  listingId: "b79810e3-ec76-45e5-84a5-1bb7430b6e2e",
  categoryId: "985082bc-5b93-4565-b746-37566d001fe6",
  code: "M09-786-S",
  machineVersion: 66,
  listingVersion: 1,
  photos: [
    { originalId: "9f6c0680-62b7-4508-834d-e4ea6f5df63c", mainId: "1bcd9d94-7177-4038-84d8-8771da5439e5", thumbnailId: "1dcbc6b7-69e7-4bcd-a267-e22e6e462a0c", sortOrder: 1 },
    { originalId: "adc40df2-d113-4f37-a4d5-46c497523257", mainId: "e6f49001-d9a5-4f68-81cc-467cd851f250", thumbnailId: "7a4f74ac-51a7-49e8-a39f-f1e16fcdbafb", sortOrder: 2 },
    { originalId: "4c754cc6-d50a-4c4e-a082-fd537ebd76bc", mainId: "fc535ae3-1ebd-4b46-95e4-aa2d1882d8f2", thumbnailId: "1b0a3a6f-a75d-48e2-a89c-c4a6022a827c", sortOrder: 3 },
  ],
} as const;

type Row = Record<string, unknown>;
function record(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Row : null;
}

export function isVerifiedPilotAuthority(value: unknown, roles: readonly string[], aal: string): boolean {
  const row = record(value);
  return aal === "aal2" && roles.includes("owner") && !!row &&
    row.is_super_admin === true && row.aal2 === true && row.technical_access === true &&
    Array.isArray(row.roles) && row.roles.includes("owner");
}

function draft(row: Row): boolean {
  return row.publication_status === "draft" && row.review_status === "draft" && row.deleted_at === null;
}

export function hasExactPilotVersions(machine: unknown, listing: unknown, category: unknown): boolean {
  const m = record(machine), l = record(listing), c = record(category);
  return !!m && !!l && !!c &&
    m.id === PILOT.machineId && m.catalog_number === PILOT.code && m.category_id === PILOT.categoryId &&
    m.row_version === PILOT.machineVersion && draft(m) &&
    l.id === PILOT.listingId && l.machine_id === PILOT.machineId && l.listing_code === PILOT.code &&
    l.kind === "sale" && l.row_version === PILOT.listingVersion && draft(l) &&
    c.id === PILOT.categoryId && c.slug === "compressors" && c.is_active === true && draft(c);
}

function hasPilotMediaState(links: unknown, derivatives: unknown, published: boolean): boolean {
  if (!Array.isArray(links) || links.length !== 3 || !Array.isArray(derivatives) || derivatives.length !== 6) return false;
  return PILOT.photos.every(photo => {
    const matches = links.filter(value => record(value)?.media_id === photo.originalId);
    if (matches.length !== 1 || record(matches[0])?.machine_id !== PILOT.machineId || record(matches[0])?.deleted_at !== null || record(matches[0])?.sort_order !== photo.sortOrder || record(matches[0])?.is_main !== (published && photo.originalId === PILOT.photos[0].originalId)) return false;
    return (["main", "thumbnail"] as const).every(variant => {
      const expected = variant === "main" ? photo.mainId : photo.thumbnailId;
      const candidates = derivatives.filter(value => {
        const row = record(value);
        return row?.original_asset_id === photo.originalId && row.variant_name === variant;
      });
      const row = candidates.length === 1 ? record(candidates[0]) : null;
      const provenance = record(row?.source_provenance);
      return !!row && row.id === expected && row.media_kind === "image" && row.storage_bucket === "machine-images" &&
        row.mime_type === "image/webp" && row.review_status === (published ? "approved" : "draft") && row.processing_status === (published ? "ready" : "review") &&
        row.is_public_approved === published && row.deleted_at === null &&
        typeof row.width_px === "number" && row.width_px > 0 && typeof row.height_px === "number" && row.height_px > 0 &&
        provenance?.entity_kind === "machine" && provenance.entity_id === PILOT.machineId;
    });
  });
}

export function hasExactPilotMedia(links: unknown, derivatives: unknown): boolean { return hasPilotMediaState(links, derivatives, false); }
export function hasPublishedPilotMedia(links: unknown, derivatives: unknown): boolean { return hasPilotMediaState(links, derivatives, true); }

export function pilotPreviewUrl(originalId: string): string | null {
  if (!PILOT.photos.some(photo => photo.originalId === originalId)) return null;
  return `/api/admin/media/${originalId}/preview?machineId=${PILOT.machineId}&variant=main`;
}

export function isPilotMain(value: unknown): value is string {
  return typeof value === "string" && PILOT.photos.some(photo => photo.originalId === value);
}
export function isSuccessfulRehearsal(value: unknown, main: string): boolean {
  const r = record(value);
  return !!r && r.status === "REHEARSAL_PASS" && r.rolled_back === true &&
    r.machine_version === 66 && r.listing_version === 1 && r.temporary_gallery_count === 3 &&
    r.temporary_approved_derivatives === 6 && r.published_machines === 0 &&
    r.published_listings === 0 && r.approved_media === 0 &&
    isPilotMain(main) && r.main_original_id === main;
}

export function isPublishedPilotVersions(machine: unknown, listing: unknown, category: unknown): { machineVersion: number; listingVersion: number } | null {
  const m = record(machine), l = record(listing), c = record(category);
  if (!m || !l || !c || m.id !== PILOT.machineId || m.catalog_number !== PILOT.code || m.category_id !== PILOT.categoryId ||
      l.id !== PILOT.listingId || l.machine_id !== PILOT.machineId || l.listing_code !== PILOT.code || l.kind !== "sale" ||
      c.id !== PILOT.categoryId || c.slug !== "compressors" || c.is_active !== true ||
      ![m,l,c].every(r => r.publication_status === "published" && r.review_status === "approved" && r.deleted_at === null) ||
      typeof m.row_version !== "number" || !Number.isSafeInteger(m.row_version) || m.row_version <= PILOT.machineVersion ||
      typeof l.row_version !== "number" || !Number.isSafeInteger(l.row_version) || l.row_version <= PILOT.listingVersion) return null;
  return { machineVersion: m.row_version, listingVersion: l.row_version };
}

export function isSuccessfulRelease(value: unknown): boolean {
  const r = record(value);
  return !!r && r.status === "published" && r.machine_id === PILOT.machineId && r.listing_id === PILOT.listingId &&
    r.main_original_id === PILOT.photos[0].originalId && r.gallery_count === 3 && r.approved_derivatives === 6 &&
    r.withdrawal_rehearsed === true && typeof r.row_version === "number" && Number.isSafeInteger(r.row_version) &&
    r.row_version > PILOT.machineVersion && typeof r.listing_version === "number" && r.listing_version > PILOT.listingVersion;
}

export function isSuccessfulRetraction(value: unknown): boolean {
  const r = record(value);
  return !!r && r.status === "withdrawn" && r.published_machines === 0 && r.published_listings === 0 && r.approved_media === 0;
}
