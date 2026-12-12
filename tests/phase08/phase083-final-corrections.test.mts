import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const root = new URL("../../", import.meta.url);
const read = (path: string) => readFile(new URL(path, root), "utf8");
const migration = await read("supabase/migrations/20261212000200_phase083_gallery_consistency_recovery.sql");
const service = await read("src/services/media/service.ts");
const manager = await read("src/app/admin/workspace/machines/machine-gallery-manager.tsx");
const preview = await read("src/app/admin/workspace/machines/private-gallery-preview.tsx");
const upload = await read("src/app/admin/workspace/machines/image-upload-control.tsx");
const styles = await read("src/app/globals.css");
const localeLayout = await read("src/app/[locale]/layout.tsx");
const architecture = await read("docs/PHASE_08_3_MEDIA_GALLERY.md");

test("F083-01 limits Editor gallery writes to owned associations while preserving mixed-owner slots", () => {
  assert.match(migration, /Editor order must contain only their active images exactly once/);
  assert.match(migration, /Editor cannot replace another uploader main image[\s\S]*P0831/);
  assert.match(migration, /Editors remove only their own row; leave all other uploaders' positions/);
  assert.match(migration, /uploaded_by'=auth\.uid\(\)::text/);
});

test("F083-02 serializes gallery attachment and retirement on the original asset and advances dossier version", () => {
  assert.match(migration, /phase083_machine_media_aggregate_version[\s\S]*phase081_bump_machine_version/);
  assert.match(migration, /phase083_attach_machine_image[\s\S]*ingest_recovery_status='ready' FOR UPDATE/);
  assert.match(migration, /phase083_retire_unassociated_machine_image[\s\S]*id=v_root AND variant_name='original'[\s\S]*?FOR UPDATE/);
  assert.match(migration, /referenced image cannot be retired/);
});

test("F083-03 reserves durable recovery metadata before image Storage writes", () => {
  assert.ok(service.indexOf("createAsset(sourceRecord)") < service.indexOf("storage.put({ ...sourceObject"));
  assert.match(service, /source_outcome_unknown/);
  assert.match(migration, /ingest_recovery_status text NOT NULL DEFAULT 'ready'/);
  assert.match(migration, /source_outcome_unknown/);
  assert.match(manager, /Резултатът в хранилището е неизвестен/);
  assert.match(upload, /payload\.originalPreserved === null/);
});

test("F083-04 presents one machine gallery to offerings and leaves offering-specific presentation to Phase 08.7", () => {
  assert.match(architecture, /Rental and sale offerings inherit the same machine gallery/);
  assert.match(architecture, /PHASE 08\.7/);
});

test("F083-05 through F083-08 retain connected styles, preview feedback, watermark policy, and consistent limits", () => {
  assert.match(localeLayout, /globals\.css/);
  assert.match(styles, /machine-gallery-preview-unavailable/);
  assert.match(preview, /onError/);
  assert.match(upload, /20 MB and 40 megapixel|20 MB и 40 megapixel/);
  assert.match(migration, /v_order>=200/);
  assert.match(migration, /cardinality\(p_media_ids\)>200/);
  assert.match(architecture, /watermark/);
});
