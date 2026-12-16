import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { PILOT, hasExactPilotMedia, hasExactPilotVersions, isVerifiedPilotAuthority, pilotPreviewUrl, isPilotMain, isSuccessfulRehearsal, isSuccessfulRelease, isSuccessfulRetraction, isPublishedPilotVersions, hasPublishedPilotMedia } from "../../src/services/cloud-catalog/pilot-review.ts";

const authority = { is_super_admin: true, aal2: true, technical_access: true, roles: ["owner", "admin", "editor"] };
const draft = { publication_status: "draft", review_status: "draft", deleted_at: null };
const machine = { ...draft, id: PILOT.machineId, category_id: PILOT.categoryId, catalog_number: PILOT.code, row_version: 66 };
const listing = { ...draft, id: PILOT.listingId, machine_id: PILOT.machineId, listing_code: PILOT.code, row_version: 1, kind: "sale" };
const category = { ...draft, id: PILOT.categoryId, slug: "compressors", is_active: true };
const links = PILOT.photos.map(p => ({ machine_id: PILOT.machineId, media_id: p.originalId, deleted_at: null, sort_order: p.sortOrder, is_main: false }));
const derivatives = PILOT.photos.flatMap(p => (["main", "thumbnail"] as const).map(variant => ({
  id: variant === "main" ? p.mainId : p.thumbnailId, original_asset_id: p.originalId, variant_name: variant,
  media_kind: "image", storage_bucket: "machine-images", mime_type: "image/webp", review_status: "draft",
  processing_status: "review", is_public_approved: false, deleted_at: null, width_px: 800, height_px: 600,
  source_provenance: { entity_kind: "machine", entity_id: PILOT.machineId },
})));

test("real Super Admin, Owner, AAL2 and technical authority are all required", () => {
  assert.equal(isVerifiedPilotAuthority(authority, ["owner"], "aal2"), true);
  assert.equal(isVerifiedPilotAuthority(authority, ["owner"], "aal1"), false);
  assert.equal(isVerifiedPilotAuthority(authority, ["admin"], "aal2"), false);
  for (const key of ["is_super_admin", "aal2", "technical_access"]) {
    assert.equal(isVerifiedPilotAuthority({ ...authority, [key]: false }, ["owner"], "aal2"), false);
    assert.equal(isVerifiedPilotAuthority({ ...authority, [key]: "true" }, ["owner"], "aal2"), false);
  }
  assert.equal(isVerifiedPilotAuthority({ ...authority, roles: ["admin"] }, ["owner"], "aal2"), false);
  assert.equal(isVerifiedPilotAuthority(null, ["owner"], "aal2"), false);
});
test("pilot identity, category, kind, draft states and exact row versions", () => {
  assert.equal(hasExactPilotVersions(machine, listing, category), true);
  assert.equal(hasExactPilotVersions({ ...machine, row_version: 67 }, listing, category), false);
  assert.equal(hasExactPilotVersions(machine, { ...listing, row_version: 2 }, category), false);
  assert.equal(hasExactPilotVersions(machine, { ...listing, kind: "rental" }, category), false);
  assert.equal(hasExactPilotVersions({ ...machine, publication_status: "published" }, listing, category), false);
  assert.equal(hasExactPilotVersions(machine, listing, { ...category, is_active: false }), false);
});
test("exact three original associations and six unique eligible variants", () => {
  assert.equal(hasExactPilotMedia(links, derivatives), true);
  assert.equal(hasExactPilotMedia([...links, links[0]], derivatives), false);
  assert.equal(hasExactPilotMedia([{ ...links[0], machine_id: "other" }, ...links.slice(1)], derivatives), false);
  assert.equal(hasExactPilotMedia(links, derivatives.slice(1)), false);
  assert.equal(hasExactPilotMedia(links, [...derivatives, derivatives[0]]), false);
  assert.equal(hasExactPilotMedia(links, [derivatives[1], ...derivatives.slice(1)]), false);
});
test("variant metadata, approval, dimensions and provenance fail closed", () => {
  for (const changes of [{ id: "other" }, { variant_name: "studio" }, { is_public_approved: true }, { width_px: 0 },
    { processing_status: "ready" }, { storage_bucket: "media-originals" }, { source_provenance: { entity_kind: "machine", entity_id: "other" } }]) {
    assert.equal(hasExactPilotMedia(links, [{ ...derivatives[0], ...changes }, ...derivatives.slice(1)]), false);
  }
});
test("preview only uses three fixed original identifiers and existing private preview URL", () => {
  assert.equal(pilotPreviewUrl("other"), null);
  for (const p of PILOT.photos) {
    assert.equal(pilotPreviewUrl(p.originalId), `/api/admin/media/${p.originalId}/preview?machineId=${PILOT.machineId}&variant=main`);
  }
});
test("page uses verified session and dynamic read-only review; no publish or service client", () => {
  const source = readFileSync(new URL("../../src/app/admin/workspace/pilot-publication/page.tsx", import.meta.url), "utf8");
  assert.ok(source.includes('requireStaffPage("staff:manage")'));
  assert.ok(source.includes('client.rpc("phase_foundation_current_authority")'));
  assert.ok(source.indexOf("isVerifiedPilotAuthority(authority.data") < source.indexOf('client.from("machines")'));
  assert.ok(source.includes('redirect("/admin/denied")'));
  assert.ok(source.includes('dynamic = "force-dynamic"'));
  assert.ok(!/\.\s*(?:insert|upsert|update|delete)\s*\(|hf15_publish_pilot|createSupabaseServiceClient/.test(source));
  assert.ok(source.includes("{ready && <section"));
});

test("successful response must prove 3/6 temporary, zero persistent and same selected cover", () => {
  const main = PILOT.photos[0].originalId;
  const result = { status: "REHEARSAL_PASS", rolled_back: true, machine_version: 66, listing_version: 1,
    temporary_gallery_count: 3, temporary_approved_derivatives: 6, published_machines: 0,
    published_listings: 0, approved_media: 0, main_original_id: main };
  assert.equal(isPilotMain(main), true);
  assert.equal(isPilotMain("unknown"), false);
  assert.equal(isSuccessfulRehearsal(result, main), true);
  assert.equal(isSuccessfulRehearsal({ ...result, rolled_back: false }, main), false);
  assert.equal(isSuccessfulRehearsal({ ...result, approved_media: 6 }, main), false);
  assert.equal(isSuccessfulRehearsal(result, PILOT.photos[1].originalId), false);
});
test("server action rechecks actual authority and calls only rehearsal RPC using fixed versions", () => {
  const source = readFileSync(new URL("../../src/app/admin/workspace/pilot-publication/actions.ts", import.meta.url), "utf8").split("export async function publishCompairAction")[0];
  assert.ok(source.includes('getStaffAccess("staff:manage")'));
  assert.ok(source.includes('client.rpc("phase_foundation_current_authority")'));
  assert.ok(source.indexOf("isVerifiedPilotAuthority(authority.data") < source.indexOf('client.rpc("hf15_rehearse_compair"'));
  assert.ok(source.includes('formData.get("review") !== "confirmed"'));
  assert.ok(source.includes("isSuccessfulRehearsal(data, main)"));
  assert.ok(!source.includes('client.rpc("hf15_publish_pilot"'));
  assert.ok(!source.includes("createSupabaseServiceClient"));
});
test("SQL installs only rehearsal wrapper and always rolls back mutation subtransaction", () => {
  const sql = readFileSync(new URL("../../docs/database-review/20261216000400_hf15_4e4_compair_rehearsal.sql", import.meta.url), "utf8");
  assert.ok(sql.includes("CREATE FUNCTION private.hf15_compair_apply("));
  assert.ok(sql.includes("CREATE FUNCTION public.hf15_rehearse_compair("));
  assert.ok(!sql.includes("CREATE FUNCTION public.hf15_publish_pilot("));
  assert.ok(sql.includes("OR NOT COALESCE(private.is_super_admin(),false)"));
  assert.ok(sql.includes("RAISE EXCEPTION 'HF15_COMPAIR_ROLLBACK' USING ERRCODE='P1501'"));
  assert.ok(sql.includes("EXCEPTION WHEN SQLSTATE 'P1501'"));
  assert.ok(sql.includes("v_result IS NULL"));
  assert.ok(sql.includes("Rollback verification failed"));
  assert.ok(sql.includes("REVOKE ALL ON FUNCTION private.hf15_compair_apply(bigint,bigint,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role"));
  assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION public.hf15_rehearse_compair(bigint,bigint,uuid,boolean) TO authenticated"));
  assert.ok(sql.includes("private.hf15_compair_apply(p_expected_machine_version,p_expected_listing_version,p_main_original_id,p_confirm_review)"));
  assert.ok(sql.trimEnd().endsWith("COMMIT;"));
});

test("published pilot state requires exact identity, approved states and advanced versions", () => {
  const pub = { publication_status: "published", review_status: "approved" };
  assert.deepEqual(isPublishedPilotVersions({ ...machine, ...pub, row_version: 77 }, { ...listing, ...pub, row_version: 2 }, { ...category, ...pub }), { machineVersion: 77, listingVersion: 2 });
  assert.equal(isPublishedPilotVersions(machine, listing, category), null);
  const approvedLinks = links.map((x, i) => ({ ...x, is_main: i === 0 }));
  const approvedMedia = derivatives.map(x => ({ ...x, review_status: "approved", processing_status: "ready", is_public_approved: true }));
  assert.equal(hasPublishedPilotMedia(approvedLinks, approvedMedia), true);
  assert.equal(hasPublishedPilotMedia(links, approvedMedia), false);
  assert.equal(hasPublishedPilotMedia(approvedLinks, derivatives), false);
});
test("release and withdrawal responses fail closed", () => {
  const result = { status: "published", machine_id: PILOT.machineId, listing_id: PILOT.listingId, row_version: 77, listing_version: 2,
    main_original_id: PILOT.photos[0].originalId, gallery_count: 3, approved_derivatives: 6, withdrawal_rehearsed: true };
  assert.equal(isSuccessfulRelease(result), true);
  assert.equal(isSuccessfulRelease({ ...result, withdrawal_rehearsed: false }), false);
  assert.equal(isSuccessfulRelease({ ...result, main_original_id: PILOT.photos[1].originalId }), false);
  assert.equal(isSuccessfulRetraction({ status: "withdrawn", published_machines: 0, published_listings: 0, approved_media: 0 }), true);
  assert.equal(isSuccessfulRetraction({ status: "withdrawn", published_machines: 1, published_listings: 0, approved_media: 0 }), false);
});
test("real release needs verified session, typed code, explicit confirmation and exact rehearsed cover", () => {
  const source = readFileSync(new URL("../../src/app/admin/workspace/pilot-publication/actions.ts", import.meta.url), "utf8").split("export async function publishCompairAction")[1].split("export async function retractCompairAction")[0];
  assert.ok(source.includes('getStaffAccess("staff:manage")'));
  assert.ok(source.includes('formData.get("code") !== PILOT.code'));
  assert.ok(source.includes('formData.get("release") !== "confirmed"'));
  assert.ok(source.indexOf("isVerifiedPilotAuthority") < source.indexOf('client.rpc("hf15_publish_pilot"'));
  assert.ok(source.includes('p_main_original_id: PILOT.photos[0].originalId'));
  assert.ok(source.includes('isSuccessfulRelease(data)'));
});
test("release SQL fingerprints existing engine and tests withdrawal in a rollback subtransaction", () => {
  const sql = readFileSync(new URL("../../docs/database-review/20261216000500_hf15_4e5_compair_release.sql", import.meta.url), "utf8");
  assert.ok(sql.includes('md5(replace(p.prosrc,chr(13)||chr(10),chr(10)))'));
  assert.ok(sql.includes("1b447c61762b266fc086a1d383764743"));
  assert.ok(sql.includes("CREATE FUNCTION public.hf15_publish_pilot("));
  assert.ok(sql.includes("CREATE FUNCTION public.hf15_retract_compair("));
  assert.ok(sql.includes("v_public := private.hf15_compair_apply"));
  assert.ok(sql.includes("v_retract := public.hf15_retract_compair(v_version,v_listing_version,true)"));
  assert.ok(sql.includes("RAISE EXCEPTION 'HF15_WITHDRAWAL_ROLLBACK' USING ERRCODE='P1502'"));
  assert.ok(sql.includes("EXCEPTION WHEN SQLSTATE 'P1502'"));
  assert.ok(sql.includes("withdrawal_rehearsed',true"));
});
