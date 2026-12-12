import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canPerformAdminOperation } from "../../src/lib/admin/permissions.ts";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFile(new URL(path, root), "utf8");
const [migration, uploadRoute, downloadRoute, page, manager, actions] = await Promise.all([
  read("supabase/migrations/20261212000300_phase084_technical_documents.sql"),
  read("src/app/api/admin/machines/[machineId]/documents/route.ts"),
  read("src/app/api/admin/machines/[machineId]/documents/[versionId]/route.ts"),
  read("src/app/admin/workspace/machines/[machineId]/page.tsx"),
  read("src/app/admin/workspace/machines/technical-document-manager.tsx"),
  read("src/app/admin/workspace/machines/document-actions.ts"),
]);

test("Owner inherits business workflows while database functions enforce AAL2 and lifecycle scope", () => {
  for (const permission of ["content:draft", "media:manage", "admin:read", "content:publish", "documents:owner", "staff:manage"] as const) {
    assert.equal(canPerformAdminOperation(["owner"], "aal2", permission), true, `Owner should perform ${permission}`);
  }
  assert.match(migration, /COALESCE\(auth\.jwt\(\)->>'aal','aal1'\)<>'aal2'/);
  assert.match(migration, /publication_status='draft'/);
  assert.match(migration, /access_classification='owner_only'/);
  assert.match(migration, /REVOKE INSERT,UPDATE,DELETE ON public\.technical_document_families/);
});

test("Owner-only document reads are denied to Admin, Editor, and AAL1 sessions", () => {
  assert.match(migration, /p_media_kind IN \('document','private_document'\)[\s\S]{0,150}aal2/);
  assert.match(migration, /private\.has_role\('owner'\) OR f\.access_classification<>'owner_only'/);
  assert.match(migration, /phase084_listing_document_access_guard[\s\S]{0,450}media_kind='private_document'/);
});

test("Document association and shared metadata mutations version the machine aggregate", () => {
  assert.match(migration, /phase084_bump_machine_document_version/);
  assert.match(migration, /row_version=row_version\+1/);
  assert.match(migration, /FOR UPDATE/);
  assert.match(migration, /phase084_update_document_metadata[\s\S]{0,1700}p_expected_version/);
  assert.match(migration, /phase084_machine_document_aggregate_version/);
  assert.match(migration, /phase084_attach_listing_document/);
  assert.match(migration, /phase084_authorized_listing_document_object/);
});

test("Uploads structurally validate PDFs before durable reservation and Storage writes", () => {
  assert.ok(uploadRoute.indexOf("validateMediaFile") < uploadRoute.indexOf("phase084_register_document_asset"));
  assert.ok(uploadRoute.indexOf("phase084_register_document_asset") < uploadRoute.indexOf(".storage.from(bucket).upload"));
  assert.match(uploadRoute, /requireRequestAccess\("content:draft"\)/);
  assert.match(uploadRoute, /source_outcome_unknown/);
  assert.match(uploadRoute, /upsert: false/);
});

test("Downloads authorize the exact machine/version server-side and remain private attachments", () => {
  assert.match(downloadRoute, /phase084_authorized_document_object/);
  assert.match(downloadRoute, /\.storage\.from\(object\.bucket_id\)\.download/);
  assert.match(downloadRoute, /Content-Disposition.*attachment/);
  assert.match(downloadRoute, /preview\?"inline"/);
  assert.match(manager, /Прегледай PDF/);
  assert.match(manager, /title_\$\{locale\.code\}/);
  assert.match(downloadRoute, /Content-Security-Policy.*sandbox/);
  assert.match(downloadRoute, /no-store/);
});

test("Dossier exposes reusable versions, bounded order, recovery feedback, and preserves Phase 08.7 publishing scope", () => {
  assert.match(page, /phase084_machine_documents/);
  assert.match(page, /phase084_available_machine_documents/);
  assert.match(page, /phase084_machine_document_recoveries/);
  assert.match(manager, /Добави нова версия/);
  assert.match(manager, /Премести нагоре/);
  assert.match(manager, /Незавършени операции/);
  assert.match(manager, /Phase 08\.7/);
  assert.match(actions, /phase084_reorder_machine_documents/);
  assert.match(actions, /phase084_attach_listing_document/);
  assert.match(manager, /Свържи с офертата/);
  assert.match(actions, /phase084_retire_incomplete_document/);
});
