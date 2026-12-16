import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { STUDIO_AI_MODES, STUDIO_AI_IDENTITIES, isStudioAiMode } from "../../src/services/media/studio-ai-modes.ts";
import { StudioPreviewCache, PREVIEW_MASK_TTL_MS } from "../../src/services/media/studio-preview-cache.ts";
const scope = { actorId: "a", machineId: "m", sourceId: "s", sourceSha256: "a".repeat(64) };
test("strict mode and pinned hybrid identity", () => {
  for (const mode of STUDIO_AI_MODES) assert.ok(isStudioAiMode(mode));
  for (const value of [undefined, null, "birefnet-general", "FAST", {}, "__proto__"]) assert.equal(isStudioAiMode(value), false);
  assert.equal(STUDIO_AI_IDENTITIES.hybrid.sha256, createHash("sha256").update(STUDIO_AI_IDENTITIES.fast.sha256 + STUDIO_AI_IDENTITIES.precise.sha256).digest("hex"));
});
test("three independent modes, no cross-mode token reuse", () => {
  const cache = new StudioPreviewCache();
  try {
    const tokens = STUDIO_AI_MODES.map((mode,i) => cache.put({...scope,mode}, Buffer.from([i+1]),1000));
    for (const [i,mode] of STUDIO_AI_MODES.entries()) for (const [j,token] of tokens.entries()) {
      assert.deepEqual(cache.get(token,{...scope,mode},1001),i===j ? Buffer.from([i+1]) : null);
    }
  } finally {cache.clear();}
});
test("replacement only invalidates same mode; source change invalidates all", () => {
  const cache = new StudioPreviewCache();
  try {
    const fast = {...scope,mode:"fast" as const}; const precise = {...scope,mode:"precise" as const};
    const a=cache.put(fast,Buffer.from([1]),1000); const b=cache.put(precise,Buffer.from([2]),1000);
    const c=cache.put(fast,Buffer.from([3]),1001);
    assert.equal(cache.get(a,fast,1002),null); assert.ok(cache.get(b,precise,1002));
    cache.put({...fast,sourceId:"other"},Buffer.from([4]),1003);
    assert.equal(cache.get(b,precise,1004),null); assert.equal(cache.get(c,fast,1004),null);
  } finally {cache.clear();}
});
test("bounded total cache and mode-specific expiry", () => {
  const cache = new StudioPreviewCache();
  try {
    const a={...scope,mode:"fast" as const}; const b={...scope,mode:"precise" as const}; const c={...scope,mode:"hybrid" as const};
    const x=cache.put(a,Buffer.alloc(17*1024*1024),1000); const y=cache.put(b,Buffer.alloc(16*1024*1024),1001);
    assert.equal(cache.get(x,a,1002),null); assert.ok(cache.get(y,b,1002));
    const z=cache.put(c,Buffer.from([1]),1002);
    assert.equal(cache.get(y,b,1001+PREVIEW_MASK_TTL_MS),null); assert.ok(cache.get(z,c,1001+PREVIEW_MASK_TTL_MS));
  } finally {cache.clear();}
});
