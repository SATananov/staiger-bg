import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import { brandedObjectKey, createBrandingKey, DEFAULT_BRANDING_SETTINGS, renderBrandedImage, validateBrandingSettings } from "../../src/services/media/branding.ts";
import { readBoundedJson } from "../../src/app/api/admin/media-studio/request.ts";
import { uploadAndVerifyBrandingObject, verifyStoredBrandingObject } from "../../src/services/media/branding-persistence.ts";
import { isSameOriginRequest } from "../../src/lib/security/same-origin.ts";
import { getRendererCanvasDimensions } from "../../src/app/admin/workspace/media-studio/live-preview.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const logo = await readFile(path.join(root, "public/images/brand/logo-vector.svg"));

test("full color official logo retains transparent background", async () => {
  const metadata = await sharp(logo, { density: 36 }).metadata();
  assert.ok(metadata.width && metadata.height);
  assert.equal(metadata.hasAlpha, true);
  assert.match(logo.toString("utf8"), /viewBox/);
  assert.deepEqual(DEFAULT_BRANDING_SETTINGS, { logoWidthPercent: 18, opacityPercent: 80, marginPercent: 3 });
});

test("branding preserves complete source frame, source bytes, and deterministic WebP output", async () => {
  const input = await sharp({ create: { width: 1200, height: 800, channels: 3, background: { r: 90, g: 130, b: 170 } } }).jpeg().toBuffer();
  const originalDigest = createHash("sha256").update(input).digest("hex");
  const first = await renderBrandedImage({ originalBytes: input, logoBytes: logo, settings: { ...DEFAULT_BRANDING_SETTINGS } });
  const second = await renderBrandedImage({ originalBytes: input, logoBytes: logo, settings: { ...DEFAULT_BRANDING_SETTINGS } });
  const metadata = await sharp(first.bytes).metadata();
  assert.equal(first.mimeType, "image/webp");
  assert.equal(metadata.format, "webp");
  assert.equal(first.width, 1200);
  assert.equal(first.height, 800);
  assert.equal(first.sha256, second.sha256);
  assert.deepEqual(first.bytes, second.bytes);
  assert.equal(createHash("sha256").update(input).digest("hex"), originalDigest);
  const before = await sharp(input).raw().toBuffer();
  const after = await sharp(first.bytes).raw().toBuffer();
  assert.notDeepEqual(after, before);
});

test("client geometry uses the exact server output dimensions for landscape, portrait and square images", async () => {
  for (const [width, height] of [[3000, 2000], [2000, 3000], [2000, 2000]] as const) {
    const bytes = await sharp({ create: { width, height, channels: 3, background: "#789abc" } }).png().toBuffer();
    const output = await renderBrandedImage({ originalBytes: bytes, logoBytes: logo, settings: { ...DEFAULT_BRANDING_SETTINGS } });
    assert.deepEqual({ width: output.width, height: output.height }, getRendererCanvasDimensions(width, height));
  }
});

test("orientation is normalized without cropping and invalid settings are rejected", async () => {
  const portrait = await sharp({ create: { width: 400, height: 700, channels: 3, background: "#8799aa" } })
    .jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const output = await renderBrandedImage({ originalBytes: portrait, logoBytes: logo, settings: { ...DEFAULT_BRANDING_SETTINGS } });
  assert.equal(output.width, 700);
  assert.equal(output.height, 400);
  assert.throws(() => validateBrandingSettings({ ...DEFAULT_BRANDING_SETTINGS, opacityPercent: 100 }));
});

test("branding identity is stable and private object paths are scoped per source", () => {
  const sourceSha256 = "a".repeat(64);
  const key = createBrandingKey({ sourceSha256, logoBytes: logo, settings: { ...DEFAULT_BRANDING_SETTINGS } });
  const secondKey = createBrandingKey({ sourceSha256, logoBytes: logo, settings: { ...DEFAULT_BRANDING_SETTINGS, logoWidthPercent: 20 } });
  assert.match(key, /^[0-9a-f]{64}$/);
  assert.notEqual(key, secondKey);
  assert.equal(brandedObjectKey("123e4567-e89b-42d3-a456-426614174000", key), `branded/123e4567-e89b-42d3-a456-426614174000/${key}.webp`);
  assert.throws(() => brandedObjectKey("../source", key));
});

test("migration enforces private unpublished branded outputs, AAL2, ownership and excluded evidence", async () => {
  const sql = await readFile(path.join(root, "supabase/migrations/20261213000500_m12_1_media_studio_branding.sql"), "utf8");
  assert.match(sql, /variant_name = 'branded'[\s\S]*?storage_bucket = 'machine-images'[\s\S]*?mime_type = 'image\/webp'/);
  assert.match(sql, /jsonb_object_keys\(p_settings\)/);
  assert.doesNotMatch(sql, /jsonb_object_length/);
  assert.match(sql, /jsonb_typeof\(p_settings->'logo_width_percent'\) IS DISTINCT FROM 'number'/);
  assert.match(sql, /p_settings IS NULL/);
  assert.match(sql, /NOT d\.is_public_approved/);
  assert.match(sql, /uploaded_by'=p_actor_id::text/);
  assert.match(sql, /technical\|drawing\|diagram\|schematic\|manual\|catalog/);
  assert.match(sql, /p_confirm_unclassified/);
  assert.match(sql, /COALESCE\(auth\.jwt\(\)->>'role',''\)<>'service_role'/);
  assert.match(sql, /storage\.objects/);
  assert.match(sql, /operation_token/);
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.phase121_reserve_branded_variant/);
  assert.match(sql, /TO service_role/);
  assert.doesNotMatch(sql, /GRANT EXECUTE ON FUNCTION public\.phase121_(?:reserve|complete)_branded_variant[^;]*TO authenticated/);
  assert.match(sql, /phase121_authorized_branded_preview\([\s\S]*?d\.id=p_derivative_id/);
  assert.match(sql, /phase121_list_branded_variants/);
  assert.match(sql, /20261213000500/);
});

test("private preview, source, save and draft preview endpoints require authorized staff access", async () => {
  const sourceRoute = await readFile(path.join(root, "src/app/api/admin/media-studio/source/route.ts"), "utf8");
  const previewRoute = await readFile(path.join(root, "src/app/api/admin/media-studio/preview/route.ts"), "utf8");
  const saveRoute = await readFile(path.join(root, "src/app/api/admin/media-studio/save/route.ts"), "utf8");
  const sourceAccess = await readFile(path.join(root, "src/services/media/branding-source-access.ts"), "utf8");
  const publicMedia = await readFile(path.join(root, "src/services/media/service.ts"), "utf8");
  const galleryPreview = await readFile(path.join(root, "src/app/api/admin/media/[assetId]/preview/route.ts"), "utf8");
  const studioPage = await readFile(path.join(root, "src/app/admin/workspace/media-studio/page.tsx"), "utf8");
  for (const route of [sourceRoute, previewRoute, saveRoute]) {
    assert.match(route, /requireRequestAccess\("content:draft"\)/);
    assert.match(route, /loadAuthorizedBrandingSource/);
    assert.match(route, /Cache-Control.*private, no-store/);
  }
  assert.match(sourceAccess, /phase083_authorized_machine_image_preview/);
  assert.match(sourceAccess, /\.eq\("variant_name", "original"\)/);
  assert.match(sourceAccess, /sha256\(originalBytes\)[\s\S]*?source\.sha256/);
  assert.match(publicMedia, /variant === "branded"\) throw/);
  assert.match(galleryPreview, /phase121_authorized_branded_preview/);
  assert.match(galleryPreview, /p_derivative_id: derivativeId/);
  assert.match(galleryPreview, /phase083_authorized_machine_image_preview/);
  assert.match(studioPage, /phase121_list_branded_variants/);
  assert.match(saveRoute, /uploadAndVerifyBrandingObject/);
  assert.match(saveRoute, /service\.rpc\("phase121_reserve_branded_variant"/);
  assert.match(saveRoute, /service\.rpc\("phase121_complete_branded_variant"/);
  assert.match(saveRoute, /derivativeId=.*row\.asset_id/);
});

test("Media Studio request bodies are parsed within a strict byte limit", async () => {
  assert.deepEqual(await readBoundedJson(new Request("http://localhost", { method: "POST", body: JSON.stringify({ machineId: "one" }) })), { ok: true, body: { machineId: "one" } });
  assert.deepEqual(await readBoundedJson(new Request("http://localhost", { method: "POST", body: "x".repeat(4097) })), { ok: false, reason: "too_large" });
  assert.deepEqual(await readBoundedJson(new Request("http://localhost", { method: "POST", body: "[]" })), { ok: false, reason: "invalid" });
});

test("same-origin guard accepts Next localhost normalization but rejects cross-origin requests", () => {
  const localAlias = new Request("http://localhost:3004/api/admin/media-studio/preview", {
    method: "POST",
    headers: { origin: "http://127.0.0.1:3004", host: "127.0.0.1:3004", "x-forwarded-host": "127.0.0.1:3004", "x-forwarded-proto": "http" },
  });
  assert.equal(isSameOriginRequest(localAlias), true);
  assert.equal(isSameOriginRequest(new Request("http://localhost:3004/api", { method: "POST", headers: { origin: "http://evil.test", host: "127.0.0.1:3004" } })), false);
  assert.equal(isSameOriginRequest(new Request("http://localhost:3004/api", { method: "POST", headers: { host: "127.0.0.1:3004" } })), false);
  assert.equal(isSameOriginRequest(new Request("http://localhost:3004/api", { method: "POST", headers: { origin: "http://127.0.0.1:3004/path", host: "127.0.0.1:3004" } })), false);
});

test("save storage helper verifies the actual downloaded bytes and supports safe retry", async () => {
  const expected = Buffer.from("synthetic-branded-webp");
  const digest = createHash("sha256").update(expected).digest("hex");
  let object: Buffer | null = null;
  let uploads = 0;
  const store = {
    async upload(_path: string, bytes: Buffer) { uploads += 1; object = Buffer.from(bytes); return { error: null }; },
    async download() { return object ? { data: new Blob([Uint8Array.from(object).buffer as ArrayBuffer]), error: null } : { data: null, error: null }; },
  };
  const first = await uploadAndVerifyBrandingObject({ store, path: "branded/synthetic.webp", expectedBytes: expected, expectedSha256: digest });
  assert.deepEqual(first, { ok: true, sha256: digest, byteSize: expected.length });
  const retry = await uploadAndVerifyBrandingObject({ store, path: "branded/synthetic.webp", expectedBytes: expected, expectedSha256: digest });
  assert.deepEqual(retry, first);
  assert.equal(uploads, 2);
  const missing = await uploadAndVerifyBrandingObject({ store: { ...store, async download() { return { data: null, error: null }; } }, path: "branded/missing.webp", expectedBytes: expected, expectedSha256: digest });
  assert.deepEqual(missing, { ok: false, reason: "verification_failed" });
  const wrongBytes = await uploadAndVerifyBrandingObject({ store: { ...store, async download() { return { data: new Blob(["corrupt"]), error: null }; } }, path: "branded/corrupt.webp", expectedBytes: expected, expectedSha256: digest });
  assert.deepEqual(wrongBytes, { ok: false, reason: "verification_failed" });
  const interrupted = await uploadAndVerifyBrandingObject({ store: { ...store, async upload() { return { error: new Error("interrupted") }; } }, path: "branded/retry.webp", expectedBytes: expected, expectedSha256: digest });
  assert.deepEqual(interrupted, { ok: false, reason: "upload_failed" });
});

test("idempotent save confirms existing object presence and rejects missing or corrupted bytes without uploading", async () => {
  const expected = Buffer.from("synthetic-branded-webp");
  const digest = createHash("sha256").update(expected).digest("hex");
  let object: Buffer | null = Buffer.from(expected);
  let downloads = 0;
  const store = {
    async download() {
      downloads += 1;
      return object ? { data: new Blob([Uint8Array.from(object).buffer as ArrayBuffer]), error: null } : { data: null, error: null };
    },
  };
  const verified = await verifyStoredBrandingObject({ store, path: "branded/existing.webp", expectedByteSize: expected.length, expectedSha256: digest });
  assert.deepEqual(verified, { ok: true, sha256: digest, byteSize: expected.length });
  object = null;
  assert.deepEqual(await verifyStoredBrandingObject({ store, path: "branded/existing.webp", expectedByteSize: expected.length, expectedSha256: digest }), { ok: false, reason: "verification_failed" });
  object = Buffer.from("corrupted");
  assert.deepEqual(await verifyStoredBrandingObject({ store, path: "branded/existing.webp", expectedByteSize: expected.length, expectedSha256: digest }), { ok: false, reason: "verification_failed" });
  assert.equal(downloads, 3);
});

test("successful Media Studio save refreshes versions and clears saved-form dirty state", async () => {
  const client = await readFile(path.join(root, "src/app/admin/workspace/media-studio/studio-client.tsx"), "utf8");
  assert.match(client, /setSettingsDirty\(false\);[\s\S]*?setConfirmUnclassified\(false\);[\s\S]*?router\.refresh\(\);/);
  assert.match(client, /saved_version_unavailable/);
});

test("Media Studio serializes saves and protects setting, variant and photo changes while saving", async () => {
  const client = await readFile(path.join(root, "src/app/admin/workspace/media-studio/studio-client.tsx"), "utf8");
  assert.match(client, /if \(saveInFlight\.current\) return;/);
  assert.match(client, /function changeSetting\([^)]*\) \{\s*if \(saveInFlight\.current\) return;/);
  assert.match(client, /function navigatePhoto\([^)]*\) \{\s*if \(saveInFlight\.current\) return;/);
  assert.match(client, /function selectExistingVariant\([^)]*\) \{\s*if \(saveInFlight\.current \|\| id === selectedExistingId\) return;/);
  assert.match(client, /disabled=\{busy === "save" \|\| props\.existingVariantsUnavailable/);
  assert.match(client, /externalLocked=\{busy === "save"\} authoritative/);
});

test("Media Studio failed saves preserve dirty state; reset/discard clears it", async () => {
  const client = await readFile(path.join(root, "src/app/admin/workspace/media-studio/studio-client.tsx"), "utf8");
  const failedResponse = client.slice(client.indexOf("if (!response.ok)"), client.indexOf("if (action === \"preview\")", client.indexOf("if (!response.ok)")));
  assert.doesNotMatch(failedResponse, /setSettingsDirty\(false\)|setConfirmUnclassified\(false\)/);
  const discard = client.slice(client.indexOf("function discardCurrentChanges"), client.indexOf("function selectExistingVariant"));
  assert.match(discard, /setSettingsDirty\(false\)/);
  assert.match(discard, /setConfirmUnclassified\(false\)/);
  assert.match(discard, /setPreviewKind\(null\)/);
});
