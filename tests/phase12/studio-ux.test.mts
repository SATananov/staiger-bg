import assert from "node:assert/strict";
import test from "node:test";
import { STUDIO_SWATCHES, STUDIO_PREFERENCE_KEY, parseStudioPreference, canAutoRefreshStudio, variantReviewLabel } from "../../src/app/admin/workspace/media-studio/studio-ux.ts";
import { DEFAULT_STUDIO_SETTINGS, STUDIO_PRESETS } from "../../src/services/media/studio-preview-settings.ts";

test("four visual swatches map to exactly the renderer presets", () => {
  assert.deepEqual(STUDIO_SWATCHES.map(x => x.preset).sort(), [...STUDIO_PRESETS].sort());
  assert.equal(STUDIO_SWATCHES.find(x => x.preset === "D_light_gray")?.background, "#ebedef");
  assert.equal(STUDIO_SWATCHES.find(x => x.preset === "A_pure_white")?.background, "#ffffff");
  assert.ok(STUDIO_SWATCHES.every(x => /[А-Яа-я]/.test(x.label)));
});
test("remembered Studio settings validate and use an independent key", () => {
  const value = {...DEFAULT_STUDIO_SETTINGS, includeLogo:false, preset:"C_industrial_blue"};
  assert.deepEqual(parseStudioPreference(JSON.stringify(value)), value);
  assert.notEqual(STUDIO_PREFERENCE_KEY, "staiger-media-studio-branding-v1");
});
test("malformed or unsafe local preferences are rejected", () => {
  for (const value of [null, "", "bad json", "null", "[]", "{}", JSON.stringify({...DEFAULT_STUDIO_SETTINGS, marginPercent:99}), JSON.stringify({...DEFAULT_STUDIO_SETTINGS, extra:true})]) assert.equal(parseStudioPreference(value), null);
});
test("automatic refresh requires a mask and all necessary confirmation", () => {
  const token = "a".repeat(64);
  assert.equal(canAutoRefreshStudio(token, true, true), true);
  assert.equal(canAutoRefreshStudio(token, false, false), true);
  assert.equal(canAutoRefreshStudio(token, true, false), false);
  for (const invalid of ["", "x".repeat(64), "a".repeat(63)]) assert.equal(canAutoRefreshStudio(invalid, false, true), false);
});
test("review labels never expose internal unknown status identifiers", () => {
  assert.equal(variantReviewLabel("in_review"), "За преглед");
  assert.equal(variantReviewLabel("approved"), "Одобрена");
  assert.equal(variantReviewLabel("draft"), "Чернова");
  assert.equal(variantReviewLabel("rejected"), "Отхвърлена");
  assert.equal(variantReviewLabel("unexpected"), "Неопределен статус");
});
