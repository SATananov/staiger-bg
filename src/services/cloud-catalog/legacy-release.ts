import { LEGACY_PLAN_SHA256 } from "./legacy-rehearsal.ts";

export const LEGACY_RELEASE_CONFIRMATION = "HF16 PUBLISH 294";
export const LEGACY_WITHDRAW_CONFIRMATION = "HF16 WITHDRAW 293";

type Row = Record<string, unknown>;
function record(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Row : null;
}

export type LegacyReleaseStatus = "READY" | "PUBLISHED" | "CHANGED" | "WITHDRAWN";
export function legacyReleaseStatus(value: unknown): LegacyReleaseStatus | null {
  const r = record(value);
  if (!r || r.plan_sha256 !== LEGACY_PLAN_SHA256) return null;
  switch (r.status) {
    case "READY": case "PUBLISHED": case "CHANGED": case "WITHDRAWN": return r.status;
    default: return null;
  }
}
export function acceptsLegacyRelease(value: unknown): boolean {
  const r = record(value);
  return !!r && r.status === "PUBLISHED" && r.plan_sha256 === LEGACY_PLAN_SHA256 &&
    r.withdrawal_rehearsed === true && r.approved_originals === 0 &&
    r.machines === 294 && r.listings === 294 && r.categories === 17 &&
    r.sales === 131 && r.rentals === 163 && r.gallery_links === 1931 &&
    r.approved_derivatives === 3630 && r.logo_only === 32 && r.approved_specs === 1807 &&
    r.approved_definitions === 66 && r.pilot_unchanged === true && r.business_content_unchanged === true;
}
export function acceptsLegacyWithdrawal(value: unknown): boolean {
  const r = record(value);
  return !!r && r.status === "WITHDRAWN" && r.plan_sha256 === LEGACY_PLAN_SHA256 &&
    r.published_machines === 1 && r.published_listings === 1 && r.approved_media === 6 &&
    r.approved_originals === 0 && r.pilot_gallery === 3 && r.lifecycle_restored === true && r.versions_not_reset === true;
}
