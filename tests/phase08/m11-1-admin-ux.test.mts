import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildCatalogueHref, buildCataloguePageHref, buildMachineDossierHref, resolveCataloguePageSize } from "../../src/app/admin/workspace/machines/catalogue-state.ts";
import { chooseMachineAdminPreview, isSafeMachinePhotoCandidate, normalizedMediaRole } from "../../src/app/admin/workspace/machines/image-selection.ts";

test("catalogue page size is restricted to the supported choices", () => {
  assert.equal(resolveCataloguePageSize("25"), 25);
  assert.equal(resolveCataloguePageSize("50"), 50);
  assert.equal(resolveCataloguePageSize("100"), 100);
  assert.equal(resolveCataloguePageSize("1000"), 25);
  assert.equal(resolveCataloguePageSize(undefined), 25);
});

test("catalogue links preserve filters and layout while changing pages", () => {
  const search = { q: "Volvo", source: "m09", category: "c1", state: "approved", layout: "cards", page: "2", size: "50" };
  const href = buildCataloguePageHref(3, search);
  const url = new URL(href, "http://local");
  assert.equal(url.searchParams.get("page"), "3");
  assert.equal(url.searchParams.get("q"), "Volvo");
  assert.equal(url.searchParams.get("source"), "m09");
  assert.equal(url.searchParams.get("category"), "c1");
  assert.equal(url.searchParams.get("layout"), "cards");
  assert.equal(url.searchParams.get("size"), "50");
});

test("dossier link encodes a local catalogue return path and requested offer section", () => {
  const href = buildMachineDossierHref("machine-1", { source: "m09", page: "4", layout: "table", create: "rental" });
  const url = new URL(href, "http://local");
  assert.equal(url.searchParams.get("tab"), "rental");
  assert.equal(url.searchParams.get("returnTo"), "/admin/workspace/machines?source=m09&create=rental&page=4&layout=table");
  assert.ok(buildCatalogueHref({ q: "A B" }).includes("q=A+B"));
});

test("approved main photograph is preferred over all provisional associated images", () => {
  const choices = [
    { id: "unknown-main", isMain: true, reviewStatus: "review", role: "", filename: "asset.jpg", mimeType: "image/jpeg", ingestStatus: "ready", processingStatus: "review" },
    { id: "approved-photo", isMain: false, reviewStatus: "approved", role: "machine_photo", filename: "machine.webp", mimeType: "image/webp", ingestStatus: "ready", processingStatus: "ready" },
    { id: "approved-main", isMain: true, reviewStatus: "approved", role: "equipment-photo", filename: "primary.jpg", mimeType: "image/jpeg", ingestStatus: "ready", processingStatus: "ready" },
  ] as const;
  const selected = chooseMachineAdminPreview(choices);
  assert.equal(selected?.image.id, "approved-main");
  assert.equal(selected?.provisional, false);
});

test("unclassified associated photographs can be provisional, while known non-photo media is excluded", () => {
  const choices = [
    { id: "plate", isMain: true, reviewStatus: "review", role: "identification_plate", filename: "serial-plate.jpg", mimeType: "image/jpeg", ingestStatus: "ready", processingStatus: "ready" },
    { id: "drawing", isMain: false, reviewStatus: "review", role: normalizedMediaRole({ source_media_classification: "unclassified", source_url: "https://legacy.test/technical-diagram.jpg" }), filename: "outline.jpg", mimeType: "image/jpeg", ingestStatus: "ready", processingStatus: "ready" },
    { id: "photo", isMain: false, reviewStatus: "review", role: "", filename: "M09-photo-01.jpg", mimeType: "image/jpeg", ingestStatus: "ready", processingStatus: "review" },
  ] as const;
  const selected = chooseMachineAdminPreview(choices);
  assert.equal(selected?.image.id, "photo");
  assert.equal(selected?.provisional, true);
  assert.equal(isSafeMachinePhotoCandidate({ role: "", filename: "manual.pdf", mimeType: "image/jpeg", ingestStatus: "ready", processingStatus: "ready" }), false);
  assert.equal(isSafeMachinePhotoCandidate({ role: "machine_photo", filename: "machine.jpg", mimeType: "application/pdf", ingestStatus: "ready", processingStatus: "ready" }), false);
  assert.equal(chooseMachineAdminPreview(choices.slice(0, 2)), null);
  assert.equal(normalizedMediaRole({ source_media_classification: "unclassified", source_url: "https://www.steiger-bg.com/upload/images/products/80-151.jpg" }), "technical_document");
  assert.equal(normalizedMediaRole({ source_media_classification: "unclassified", source_url: "https://www.steiger-bg.com/upload/images/products/80-17.jpg" }), "technical_document");
});

test("hidden picker fallback stays hidden until an image error", () => {
  const css = readFileSync(new URL("../../src/app/admin/admin.module.css", import.meta.url), "utf8");
  assert.match(css, /\.mediaPickerThumbFallback\[hidden\]\s*\{\s*display:\s*none;\s*\}/);
});
