import assert from "node:assert/strict";
import test from "node:test";
import { bestPublicVisual, normalizePublicVisualVariant, orderPublicVisuals, shouldUsePublicWatermark } from "../../src/services/public-visuals.ts";

test("public visual priority prefers studio then branded then original-family media", () => {
  const ordered = orderPublicVisuals([
    { src: "/api/legacy-catalog-image/legacy-a", variant: "legacy" as const },
    { src: "/images/processed/main.webp", variant: "main" as const },
    { src: "/images/processed/branded.webp", variant: "branded" as const },
    { src: "/images/processed/studio.webp", variant: "studio" as const },
  ]);
  assert.deepEqual(ordered.map((item) => item.variant), ["studio", "branded", "main", "legacy"]);
  assert.equal(bestPublicVisual(ordered)?.variant, "studio");
});

test("legacy catalogue routes infer the legacy variant automatically", () => {
  assert.equal(normalizePublicVisualVariant({ src: "/api/legacy-catalog-image/demo-hash" }), "legacy");
  assert.equal(normalizePublicVisualVariant({ src: "/images/catalog/machine.webp" }), undefined);
});

test("watermark is restricted to legacy/original/public-source media and never applied on branded or studio variants", () => {
  assert.equal(shouldUsePublicWatermark({ src: "/api/legacy-catalog-image/demo-hash" }, "auto"), true);
  assert.equal(shouldUsePublicWatermark({ src: "/images/catalog/main.webp", variant: "main" }, "auto"), true);
  assert.equal(shouldUsePublicWatermark({ src: "/images/catalog/original.webp", variant: "original" }, true), true);
  assert.equal(shouldUsePublicWatermark({ src: "/images/catalog/branded.webp", variant: "branded" }, "auto"), false);
  assert.equal(shouldUsePublicWatermark({ src: "/images/catalog/studio.webp", variant: "studio" }, true), false);
  assert.equal(shouldUsePublicWatermark({ src: "/images/catalog/photo.webp" }, "auto"), false);
  assert.equal(shouldUsePublicWatermark({ src: "/images/catalog/photo.webp" }, true), true);
  assert.equal(shouldUsePublicWatermark(undefined, "auto"), false);
});
