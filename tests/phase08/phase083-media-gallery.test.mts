import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";
import { generateImageDerivatives } from "../../src/services/media/image-processing.ts";
import { validateMediaFile, MediaValidationError } from "../../src/services/media/validation.ts";
import { canPerformAdminOperation } from "../../src/lib/admin/permissions.ts";

const migration = await readFile(new URL("../../supabase/migrations/20261212000100_phase083_machine_gallery_management.sql", import.meta.url), "utf8");
const uploadRoute = await readFile(new URL("../../src/app/api/admin/media/upload/route.ts", import.meta.url), "utf8");
const previewRoute = await readFile(new URL("../../src/app/api/admin/media/[assetId]/preview/route.ts", import.meta.url), "utf8");
const adapter = await readFile(new URL("../../src/services/media/supabase-adapter.ts", import.meta.url), "utf8");
const page = await readFile(new URL("../../src/app/admin/workspace/machines/[machineId]/page.tsx", import.meta.url), "utf8");
const gallery = await readFile(new URL("../../src/app/admin/workspace/machines/machine-gallery-manager.tsx", import.meta.url), "utf8");

test("F083 registration and processing metadata use draft-scoped AAL2 RPCs", () => {
  assert.match(adapter, /phase083_register_machine_image/);
  assert.match(adapter, /phase083_set_machine_image_processing_status/);
  assert.match(migration, /publication_status='draft'/);
  assert.match(migration, /source_provenance->>'uploaded_by'=auth\.uid\(\)::text/);
  assert.match(migration, /REVOKE DELETE ON public\.media_assets/);
  assert.match(migration, /phase083_retire_unassociated_machine_image/);
  assert.match(migration, /phase083_list_unassociated_machine_images/);
});

test("F083 role boundary permits Editor draft media without granting global media management", () => {
  assert.equal(canPerformAdminOperation(["editor"], "aal2", "content:draft"), true);
  assert.equal(canPerformAdminOperation(["editor"], "aal2", "media:manage"), false);
  assert.equal(canPerformAdminOperation(["owner"], "aal2", "media:manage"), true);
  assert.match(uploadRoute, /requireRequestAccess\("content:draft"\)/);
  assert.match(uploadRoute, /entityType !== "machine"[\s\S]*?role === "owner" \|\| role === "admin"/);
  assert.match(migration, /private\.has_role\('owner'\) OR private\.has_role\('admin'\) OR private\.has_role\('editor'\)/);
});

test("F083 gallery ordering, main image, text and removal are version-checked database operations", () => {
  for (const fn of ["phase083_attach_machine_image", "phase083_remove_machine_image", "phase083_reorder_machine_gallery", "phase083_set_machine_main_image", "phase083_update_machine_image_text"]) {
    assert.match(migration, new RegExp(`FUNCTION public\\.${fn}\\(`));
    assert.match(migration, /p_expected_version bigint/);
  }
  assert.match(migration, /gallery order must include every active association exactly once/);
  assert.match(migration, /SET deleted_at=now\(\),is_main=false/);
  assert.match(migration, /FOR item IN SELECT key,value,500 AS max_length FROM jsonb_each\(p_alt_text\)/);
  assert.match(gallery, /action=\{removeMachineImageAssociation\}/);
  assert.match(gallery, /Задай основно/);
  assert.match(gallery, /retireUnassociatedMachineImage/);
  assert.match(page, /MachineGalleryManager/);
});

test("F083 only signs an authorized WebP derivative and blocks published image mutation", () => {
  assert.match(previewRoute, /phase083_authorized_machine_image_preview/);
  assert.match(previewRoute, /storage\.from\("machine-images"\)\.createSignedUrl/);
  assert.match(migration, /published media requires an approved revision/);
  assert.match(migration, /variant_name=p_variant AND d\.media_kind='image'/);
  assert.match(migration, /REVOKE DELETE ON public\.media_assets/);
});

test("F083 runs the actual local image validator and WebP derivative pipeline without changing source bytes", async () => {
  const original = await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 210, g: 25, b: 35 } } }).png().toBuffer();
  const expectedHash = createHash("sha256").update(original).digest("hex");
  const validated = await validateMediaFile({ bytes: original, originalFilename: "synthetic-gallery.png", declaredMimeType: "image/png", mediaKind: "image" });
  assert.equal(validated.sha256, expectedHash);
  assert.deepEqual(validated.bytes, original);
  const variants = await generateImageDerivatives(validated);
  assert.deepEqual(variants.map((variant) => variant.variant), ["main", "thumbnail"]);
  for (const variant of variants) {
    assert.equal(variant.mimeType, "image/webp");
    assert.equal((await sharp(variant.bytes).metadata()).format, "webp");
    assert.notEqual(variant.sha256, expectedHash);
  }
  await assert.rejects(() => validateMediaFile({ bytes: original, originalFilename: "unsupported.gif", declaredMimeType: "image/gif", mediaKind: "image" }), MediaValidationError);
});
