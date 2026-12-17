import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { acceptsLegacyRehearsal, LEGACY_PLAN_SHA256 } from "../../src/services/cloud-catalog/legacy-rehearsal.ts";

const good = {
  status: "REHEARSAL_PASS", rolled_back: true, plan_sha256: LEGACY_PLAN_SHA256, exact_state_restored: true,
  persistent_published_machines: 1, persistent_published_listings: 1, persistent_approved_media: 6,
  persistent_approved_originals: 0, pilot_gallery: 3,
  temporary: { status: "TEMPORARY_PASS", machines: 294, listings: 294, categories: 17, sales: 131, rentals: 163,
    gallery_links: 1931, approved_derivatives: 3630, logo_only: 32, approved_specs: 1807, approved_definitions: 66,
    pilot_unchanged: true, business_content_unchanged: true }
};
test("accepts only exact successful rollback result", () => {
  assert.equal(acceptsLegacyRehearsal(good), true);
  assert.equal(acceptsLegacyRehearsal(null), false);
  assert.equal(acceptsLegacyRehearsal([good]), false);
  for (const [k,v] of Object.entries(good)) {
    assert.equal(acceptsLegacyRehearsal({...good,[k]: typeof v === "number" ? v+1 : null}), false, k);
  }
  for (const [k,v] of Object.entries(good.temporary)) {
    assert.equal(acceptsLegacyRehearsal({...good,temporary:{...good.temporary,[k]:typeof v === "number" ? v+1 : null}}), false, k);
  }
});

const sql = readFileSync("docs/database-review/20261217000100_hf16_3a_legacy_rehearsal.sql","utf8");
const action = readFileSync("src/app/admin/workspace/legacy-publication/actions.ts","utf8");
const page = readFileSync("src/app/admin/workspace/legacy-publication/page.tsx","utf8");
const form = readFileSync("src/app/admin/workspace/legacy-publication/rehearsal-form.tsx","utf8");

test("exact plan fingerprint, closed source families and scoped draft-only main and thumbnail", () => {
  assert.ok(sql.includes(LEGACY_PLAN_SHA256));
  assert.ok(sql.includes("bool_and(disposition IN"));
  assert.ok(sql.includes("a.variant_name IN ('main','thumbnail')"));
  assert.ok(sql.includes("n<>3624"));
  assert.ok(sql.includes("n<>293"));
  assert.ok(sql.includes("before_content IS DISTINCT FROM private.hf16_state_digest(true)"));
  assert.ok(sql.includes("total_links<>1931 OR matched<>1928 OR no_images<>32"));
  assert.doesNotMatch(sql,/UPDATE\s+public\.machine_media/i);
  assert.doesNotMatch(sql,/UPDATE\s+storage\./i);
});

test("only authenticated rehearsal surface and unconditional sentinel rollback", () => {
  assert.deepEqual([...sql.matchAll(/CREATE FUNCTION public\.([a-z0-9_]+)\(/g)].map(m=>m[1]),["hf16_rehearse_legacy"]);
  assert.ok(sql.includes("PERFORM private.hf16_owner_required()"));
  assert.ok(sql.includes("RAISE EXCEPTION 'HF16_LEGACY_ROLLBACK' USING ERRCODE='P1601'"));
  assert.ok(sql.includes("before_state IS DISTINCT FROM private.hf16_state_digest(false)"));
  assert.ok(sql.includes("p IS DISTINCT FROM private.hf16_exact_plan()"));
  assert.ok(sql.includes("GRANT EXECUTE ON FUNCTION public.hf16_rehearse_legacy(text,text,boolean) TO authenticated"));
});

test("admin route and server action use verified owner session and explicit confirmation", () => {
  assert.ok(page.includes('requireStaffPage("staff:manage")'));
  assert.ok(action.includes('getStaffAccess("staff:manage")'));
  assert.ok(page.includes("isVerifiedPilotAuthority"));
  assert.ok(action.includes("isVerifiedPilotAuthority"));
  assert.ok(action.includes('formData.get("archive") !== "confirmed"'));
  assert.ok(action.includes('formData.get("rollback") !== "confirmed"'));
  assert.ok(form.includes("1 746"));
  assert.ok(action.includes('client.rpc("hf16_rehearse_legacy"'));
  assert.doesNotMatch(action,/service_role|createServiceClient|hf16_publish/);
});
