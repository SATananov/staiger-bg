import { isMachineBrandingCandidate, MACHINE_PHOTO_ROLES, normalizedMediaRole } from "@/app/admin/workspace/machines/image-selection";

export type BrandingSourceMetadata = {
  id: string;
  variant_name: string;
  media_kind: string;
  storage_bucket: string;
  storage_key: string;
  mime_type: string;
  sha256: string;
  byte_size: number;
  original_filename: string | null;
  processing_status: string;
  ingest_recovery_status: string | null;
  review_status: string;
  source_provenance: Record<string, unknown> | null;
};

const APPROVED_PHOTO_ROLES = new Set([
  ...MACHINE_PHOTO_ROLES,
  "detail_photo", "detail_photograph", "component_photo", "closeup",
]);

export function getBrandingSourceEligibility(source: BrandingSourceMetadata): "eligible" | "requires_confirmation" | "excluded" {
  const candidate = {
    id: source.id,
    isMain: false,
    reviewStatus: source.review_status,
    role: normalizedMediaRole(source.source_provenance),
    filename: source.original_filename,
    mimeType: source.mime_type,
    ingestStatus: source.ingest_recovery_status,
    processingStatus: source.processing_status,
  };
  if (source.variant_name !== "original" || source.media_kind !== "image" || source.storage_bucket !== "media-originals"
    || !/^[0-9a-f]{64}$/i.test(source.sha256) || source.review_status === "rejected"
    || !isMachineBrandingCandidate(candidate)) return "excluded";
  const role = candidate.role.toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");
  return APPROVED_PHOTO_ROLES.has(role) ? "eligible" : "requires_confirmation";
}
