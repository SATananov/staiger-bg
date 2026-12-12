import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFile(new URL(path, root), "utf8");
const [migration, manager, route, pdf, validation, actions] = await Promise.all([
  read("supabase/migrations/20261212000400_phase084_final_corrections.sql"),
  read("src/app/admin/workspace/machines/technical-document-manager.tsx"),
  read("src/app/api/admin/machines/[machineId]/documents/route.ts"),
  read("src/services/media/pdf-validation.ts"),
  read("src/services/media/validation.ts"),
  read("src/app/admin/workspace/machines/document-actions.ts"),
]);

test("metadata updates use patch semantics and explicit null or empty values clear nullable fields", () => {
  assert.match(migration, /CASE WHEN p_metadata \? 'manufacturer_id' THEN NULLIF\(p_metadata->>'manufacturer_id',''\)::uuid ELSE v_family\.manufacturer_id END/);
  assert.match(migration, /CASE WHEN p_metadata \? 'applicable_model' THEN NULLIF\(p_metadata->>'applicable_model',''\) ELSE v_family\.applicable_model END/);
  assert.match(migration, /visibility transition requires an approved storage and review workflow/);
  assert.match(migration, /FROM public\.listing_documents ld JOIN public\.listings l ON l\.id=ld\.listing_id[\s\S]*WHERE v\.family_id=f\.id AND l\.machine_id=p_machine_id/);
  assert.match(migration, /published document content requires an approved revision/);
  assert.match(actions, /manufacturerAction==="set"[\s\S]*metadata\.manufacturer_id=manufacturerId/);
  assert.match(actions, /manufacturerAction==="clear"\)metadata\.manufacturer_id=null/);
  assert.match(actions, /modelAction==="clear"\)metadata\.applicable_model=null/);
});

test("reordering submits only the actor-manageable subset and preserves hidden document positions", () => {
  assert.match(manager, /manageableDocuments=documents\.filter\(doc=>doc\.can_manage\)/);
  assert.match(manager, /manageableDocuments\.map\(item=><input[^>]+name="orderVersionId"/);
  assert.match(migration, /slots AS \([\s\S]*?md\.sort_order AS pos[\s\S]*?row_number\(\) OVER\(ORDER BY md\.sort_order/);
  assert.match(migration, /UPDATE public\.machine_documents md SET sort_order=slots\.pos/);
});

test("incomplete-version recovery and retirement are scoped to the target version and preserve storage bytes", () => {
  assert.match(migration, /document_version_id=v_version AND deleted_at IS NULL/);
  assert.match(migration, /media_id=p_asset_id/);
  assert.match(migration, /UPDATE public\.media_assets SET deleted_at=now\(\),deleted_by=auth\.uid\(\)/);
  assert.doesNotMatch(migration, /storage\.from\([^)]*\)\.remove/);
});

test("public-intended uploads remain Owner-selected and private until the later publication workflow", () => {
  assert.match(route, /"internal", "owner_only", "public_intended"/);
  assert.match(route, /access\.context\.roles\.includes\("owner"\)/);
  assert.match(route, /accessClass === "owner_only" \? "private-documents" : "machine-documents"/);
  assert.match(migration, /a\.is_public_approved AND a\.review_status='approved'[\s\S]*l\.publication_status='published'/);
  assert.match(manager, /Предназначен за публикация след одобрение/);
  assert.match(migration, /only Owner may mark a document public-intended/);
  assert.match(migration, /private\.phase084_can_read_listing_document\(listing_id,media_id\)/);
  assert.match(migration, /v_family IS NULL/);
});

test("PDF validation supports request cancellation, bounded structural parsing, teardown and private sandboxed preview", async () => {
  assert.match(validation, /signal\?: AbortSignal/);
  assert.match(validation, /validatePdfStructure\(bytes, input\.signal\)/);
  assert.match(pdf, /MAX_PAGES = 500/);
  assert.match(pdf, /MAX_PARSE_TIME_MS = 8_000/);
  assert.match(pdf, /signal\.addEventListener\("abort"/);
  assert.match(pdf, /await task\.destroy\(\)/);
  const download = await read("src/app/api/admin/machines/[machineId]/documents/[versionId]/route.ts");
  assert.match(download, /Content-Security-Policy.*sandbox/);
  assert.match(download, /no-store/);
});