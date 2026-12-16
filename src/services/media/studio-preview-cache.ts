import { randomBytes } from "node:crypto";
import type { StudioAiMode } from "./studio-ai-modes.ts";
export type PreviewScope = { actorId: string; machineId: string; sourceId: string; sourceSha256: string; mode?: StudioAiMode };
export const PREVIEW_MASK_TTL_MS = 15 * 60 * 1000;
const MAX_MASK_BYTES = 32 * 1024 * 1024;
const TOKEN = /^[0-9a-f]{64}$/;
type Entry = { token: string; scope: PreviewScope; mask: Buffer; expires: number; timer: ReturnType<typeof setTimeout> };
const sameSource = (a: PreviewScope, b: PreviewScope) => a.actorId === b.actorId && a.machineId === b.machineId && a.sourceId === b.sourceId && a.sourceSha256 === b.sourceSha256;
/** At most three independent mode masks for one source/actor, 32 MiB total, never persisted. */
export class StudioPreviewCache {
  private entries = new Map<string, Entry>();
  private remove(token: string) { const e = this.entries.get(token); if (e) clearTimeout(e.timer); this.entries.delete(token); }
  clear() { for (const token of this.entries.keys()) this.remove(token); }
  put(scope: PreviewScope, mask: Buffer, now = Date.now()): string {
    if (mask.length < 1 || mask.length > MAX_MASK_BYTES || !TOKEN.test(scope.sourceSha256)) throw new Error("invalid_mask");
    for (const [token,e] of this.entries) if (!sameSource(e.scope,scope) || e.scope.mode === scope.mode || e.expires <= now) this.remove(token);
    let total = mask.length + [...this.entries.values()].reduce((sum,e) => sum + e.mask.length,0);
    for (const [token,e] of this.entries) { if (total <= MAX_MASK_BYTES && this.entries.size < 3) break; total -= e.mask.length; this.remove(token); }
    const token = randomBytes(32).toString("hex");
    const timer = setTimeout(() => this.remove(token), PREVIEW_MASK_TTL_MS); timer.unref?.();
    this.entries.set(token,{token,scope:{...scope},mask:Buffer.from(mask),expires:now+PREVIEW_MASK_TTL_MS,timer});
    return token;
  }
  get(token: string, scope: PreviewScope, now = Date.now()): Buffer | null {
    const e = this.entries.get(token);
    if (!e || !TOKEN.test(token)) return null;
    if (e.expires <= now) { this.remove(token); return null; }
    if (!sameSource(e.scope, scope) || e.scope.mode !== scope.mode) return null;
    return Buffer.from(e.mask);
  }
}
