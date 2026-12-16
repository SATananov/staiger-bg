import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_STUDIO_SETTINGS, STUDIO_POSITIONS, STUDIO_PRESETS, validateStudioRenderSettings } from "../../src/services/media/studio-preview-settings.ts";
import { StudioPreviewCache, PREVIEW_MASK_TTL_MS } from "../../src/services/media/studio-preview-cache.ts";
const scope = { actorId: "actor-a", machineId: "machine-a", sourceId: "photo-a", sourceSha256: "a".repeat(64) };
test("four presets and all nine positions retain exact values", () => {
  for (const preset of STUDIO_PRESETS) for (const position of STUDIO_POSITIONS) {
    const value = { ...DEFAULT_STUDIO_SETTINGS, preset, position };
    assert.deepEqual(validateStudioRenderSettings(value), value);
  }
});
test("logo may be disabled and numerical boundaries are accepted", () => {
  const value = { ...DEFAULT_STUDIO_SETTINGS, includeLogo: false, logoWidthPercent: 8, opacityPercent: 30, marginPercent: 1 };
  assert.deepEqual(validateStudioRenderSettings(value), value);
  assert.doesNotThrow(() => validateStudioRenderSettings({ ...value, logoWidthPercent: 24, opacityPercent: 90, marginPercent: 8 }));
});
test("invalid and unexpected settings are rejected", () => {
  for (const patch of [{ position: "xx" }, { preset: "invalid" }, { includeLogo: "true" }, { logoWidthPercent: 7 }, { opacityPercent: 91 }, { marginPercent: 0 }, { opacityPercent: 30.5 }, { unwanted: true }]) {
    assert.throws(() => validateStudioRenderSettings({ ...DEFAULT_STUDIO_SETTINGS, ...patch }), /invalid_settings/);
  }
  assert.throws(() => validateStudioRenderSettings(null));
});
test("cache copies mask and never stores original bytes", () => {
  const cache = new StudioPreviewCache();
  try {
    const mask = Buffer.from([1, 2, 3]); const token = cache.put(scope, mask, 1000);
    mask[0] = 9;
    const first = cache.get(token, scope, 1001)!; assert.deepEqual([...first], [1, 2, 3]);
    first[1] = 9; assert.deepEqual([...cache.get(token, scope, 1002)!], [1, 2, 3]);
  } finally { cache.clear(); }
});
test("cache rejects wrong actor, machine, source, digest and token", () => {
  const cache = new StudioPreviewCache();
  try {
    const token = cache.put(scope, Buffer.from([1]), 1000);
    for (const patch of [{ actorId: "b" }, { machineId: "b" }, { sourceId: "b" }, { sourceSha256: "b".repeat(64) }]) assert.equal(cache.get(token, { ...scope, ...patch }, 1001), null);
    assert.equal(cache.get("b".repeat(64), scope, 1001), null);
    assert.ok(cache.get(token, scope, 1001));
  } finally { cache.clear(); }
});
test("expiry, replacement and clear invalidate tokens", () => {
  const cache = new StudioPreviewCache();
  try {
    const first = cache.put(scope, Buffer.from([1]), 1000);
    assert.equal(cache.get(first, scope, 1000 + PREVIEW_MASK_TTL_MS), null);
    const second = cache.put(scope, Buffer.from([2]), 2000);
    const third = cache.put(scope, Buffer.from([3]), 2001);
    assert.equal(cache.get(second, scope, 2002), null);
    assert.deepEqual([...cache.get(third, scope, 2002)!], [3]);
    cache.clear(); assert.equal(cache.get(third, scope, 2003), null);
  } finally { cache.clear(); }
});
test("cache rejects empty, oversized and invalid digest masks", () => {
  const cache = new StudioPreviewCache();
  assert.throws(() => cache.put(scope, Buffer.alloc(0)));
  assert.throws(() => cache.put(scope, Buffer.alloc(32 * 1024 * 1024 + 1)));
  assert.throws(() => cache.put({ ...scope, sourceSha256: "invalid" }, Buffer.from([1])));
});
