export const LEGACY_PLAN_SHA256 = "51a839244103e6e55b1851994f55b38c0090ece71d8b80047ac71a36c2fe8ad6";
export const LEGACY_REHEARSAL_CONFIRMATION = "HF16 LEGACY 294";

type Row = Record<string, unknown>;
function record(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Row : null;
}

export function acceptsLegacyRehearsal(value: unknown): boolean {
  const r = record(value);
  const t = record(r?.temporary);
  return !!r && !!t &&
    r.status === "REHEARSAL_PASS" && r.rolled_back === true &&
    r.plan_sha256 === LEGACY_PLAN_SHA256 && r.exact_state_restored === true &&
    r.persistent_published_machines === 1 && r.persistent_published_listings === 1 &&
    r.persistent_approved_media === 6 && r.persistent_approved_originals === 0 && r.pilot_gallery === 3 &&
    t.status === "TEMPORARY_PASS" && t.machines === 294 && t.listings === 294 &&
    t.categories === 17 && t.sales === 131 && t.rentals === 163 && t.gallery_links === 1931 &&
    t.approved_derivatives === 3630 && t.logo_only === 32 && t.approved_specs === 1807 &&
    t.approved_definitions === 66 && t.pilot_unchanged === true && t.business_content_unchanged === true;
}
