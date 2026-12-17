import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { acceptsLegacyRelease, acceptsLegacyWithdrawal, legacyReleaseStatus, LEGACY_RELEASE_CONFIRMATION, LEGACY_WITHDRAW_CONFIRMATION } from "../../src/services/cloud-catalog/legacy-release.ts";
import { LEGACY_PLAN_SHA256 } from "../../src/services/cloud-catalog/legacy-rehearsal.ts";
const published = {status:"PUBLISHED",plan_sha256:LEGACY_PLAN_SHA256,withdrawal_rehearsed:true,approved_originals:0,machines:294,listings:294,categories:17,sales:131,rentals:163,gallery_links:1931,approved_derivatives:3630,logo_only:32,approved_specs:1807,approved_definitions:66,pilot_unchanged:true,business_content_unchanged:true};
const withdrawn = {status:"WITHDRAWN",plan_sha256:LEGACY_PLAN_SHA256,published_machines:1,published_listings:1,approved_media:6,approved_originals:0,pilot_gallery:3,lifecycle_restored:true,versions_not_reset:true};
test("release and withdrawal require all exact counts and flags",()=>{
  for(const [good,accepts] of [[published,acceptsLegacyRelease],[withdrawn,acceptsLegacyWithdrawal]] as const){
    assert.equal(accepts(good),true);
    assert.equal(accepts(null),false);assert.equal(accepts([good]),false);
    for(const [k,v] of Object.entries(good))assert.equal(accepts({...good,[k]:typeof v==="number"?v+1:null}),false,k);
  }
});
test("status fails closed on unknown or mismatched plan",()=>{
  for(const status of ["READY","PUBLISHED","CHANGED","WITHDRAWN"])assert.equal(legacyReleaseStatus({status,plan_sha256:LEGACY_PLAN_SHA256}),status);
  assert.equal(legacyReleaseStatus({status:"PUBLISHED",plan_sha256:"wrong"}),null);
  assert.equal(legacyReleaseStatus({status:"TEMPORARY_PASS",plan_sha256:LEGACY_PLAN_SHA256}),null);
});
const sql=readFileSync("docs/database-review/20261217000500_hf16_4_legacy_release.sql","utf8").replace(/\r\n/g,"\n");
const batch=readFileSync("docs/database-review/20261217000400_hf16_3c_gallery_batch.sql","utf8").replace(/\r\n/g,"\n");
const initial=readFileSync("docs/database-review/20261217000100_hf16_3a_legacy_rehearsal.sql","utf8").replace(/\r\n/g,"\n");
const actions=readFileSync("src/app/admin/workspace/legacy-publication/release-actions.ts","utf8");
const page=readFileSync("src/app/admin/workspace/legacy-publication/page.tsx","utf8");
const form=readFileSync("src/app/admin/workspace/legacy-publication/release-forms.tsx","utf8");
test("installation fingerprints every reused private function body against the exact rehearsed SQL",()=>{
  for(const [source,name] of [[initial,"hf16_exact_plan"],[initial,"hf16_assert_plan"],[initial,"hf16_owner_required"],[initial,"hf16_state_digest"],[batch,"hf16_apply_exact_rehearsal"],[batch,"hf16_catalog_gallery_batch"],[batch,"hf15_catalog_gallery_rows"]]){
    const match=source.match(new RegExp("CREATE (?:OR REPLACE )?FUNCTION private\\."+name+"\\([^)]*\\)[\\s\\S]*? AS (\\$\\w+\\$)([\\s\\S]*?)\\1;"));
    assert.ok(match,name);
    assert.ok(sql.includes(createHash("sha256").update(match[2]).digest("hex")),name);
  }
});
test("real publication invokes existing exact engine, then rehearses inverse and checks full digest before receipt",()=>{
  const release=sql.split("AS $release$")[1].split("$release$;")[0];
  const steps=["PERFORM private.hf16_owner_required()","LOCK TABLE","p:=private.hf16_exact_plan()","PERFORM private.hf16_assert_plan(p)","before_lifecycle:=private.hf16_release_digest(true)","outcome:=private.hf16_apply_exact_rehearsal(p)","after_full:=private.hf16_release_digest(false)","inverse_outcome:=private.hf16_restore_legacy(p,before_lifecycle)","RAISE EXCEPTION 'HF16_WITHDRAWAL_ROLLBACK' USING ERRCODE='P1602'","after_full IS DISTINCT FROM private.hf16_release_digest(false)","INSERT INTO private.hf16_legacy_release_receipts","INSERT INTO private.audit_events"];
  let position=-1;
  for(const step of steps){const next=release.indexOf(step,position+1);assert.ok(next>position,step);position=next;}
  assert.match(release,/EXCEPTION WHEN SQLSTATE 'P1602'/);
  assert.match(release,/p_confirmation IS DISTINCT FROM 'HF16 PUBLISH 294'/);
});
test("inverse updates precisely nine rehearsed relations with matching row counts and no delete or file operations",()=>{
  const inverse=sql.split("AS $restore$")[1].split("$restore$;")[0];
  const matches=[...inverse.matchAll(/UPDATE public\.(\w+) [\s\S]*?IF n<>(\d+)/g)].map(m=>[m[1],Number(m[2])]);
  assert.deepEqual(matches,[["listings",293],["machines",293],["listing_translations",1172],["machine_translations",1172],["category_translations",64],["categories",16],["machine_specifications",1807],["specification_definitions",66],["media_assets",3624]]);
  assert.doesNotMatch(inverse,/\bDELETE\s+FROM|UPDATE\s+storage\.|UPDATE\s+public\.machine_media/i);
  assert.ok(inverse.includes("p_before_lifecycle IS DISTINCT FROM private.hf16_release_digest(true)"));
  assert.ok(inverse.includes("code<>'M09-786-S'")&&inverse.includes("row_version=78")&&inverse.includes("row_version=2"));
  assert.ok(sql.includes("r.after_full IS DISTINCT FROM private.hf16_release_digest(false)"));
  assert.ok(sql.includes("body-ARRAY['row_version','updated_at']"));
  assert.ok(sql.includes("withdrawn_at IS NULL"));
});
test("only exact new authenticated RPCs, no public receipt, no service role or anonymous permission",()=>{
  const names=[...sql.matchAll(/CREATE FUNCTION public\.(\w+)\(/g)].map(m=>m[1]);
  assert.deepEqual(names,["hf16_publish_legacy","hf16_withdraw_legacy","hf16_legacy_release_status"]);
  assert.ok(sql.includes("ALTER TABLE private.hf16_legacy_release_receipts ENABLE ROW LEVEL SECURITY"));
  assert.ok(sql.includes("REVOKE ALL ON TABLE private.hf16_legacy_release_receipts FROM PUBLIC,anon,authenticated,service_role"));
  for(const name of names)assert.match(sql,new RegExp("REVOKE ALL ON FUNCTION public\\."+name+"\\([^)]*\\) FROM PUBLIC,anon,authenticated,service_role"));
  assert.ok(sql.includes("SET LOCAL ROLE authenticated"));
  assert.ok(sql.includes("receipt_count"));
});
test("verified UI status gates real actions; explicit codes and archive/withdraw confirmations",()=>{
  assert.ok(page.includes('requireStaffPage("staff:manage")')&&page.includes('client.rpc("hf16_legacy_release_status")'));
  assert.ok(page.includes('status === "READY" &&')&&page.includes('status === "PUBLISHED" &&')&&page.includes('status === "CHANGED" &&'));
  assert.equal(actions.match(/getStaffAccess\("staff:manage"\)/g)?.length,2);
  assert.equal(actions.match(/isVerifiedPilotAuthority\(authority.data, roles, aal\)/g)?.length,2);
  assert.ok(actions.includes('formData.get("archive") !== "confirmed"')&&actions.includes('formData.get("release") !== "confirmed"')&&actions.includes('formData.get("withdraw") !== "confirmed"'));
  assert.ok(form.includes("1 746"));assert.ok(form.includes("state.status !=="));
  assert.ok(sql.includes(LEGACY_RELEASE_CONFIRMATION)&&sql.includes(LEGACY_WITHDRAW_CONFIRMATION));
  assert.doesNotMatch(actions,/service_role|createServiceClient/);
});
