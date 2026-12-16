import { randomBytes } from "node:crypto";
export type PreviewScope = { actorId: string; machineId: string; sourceId: string; sourceSha256: string };
export const PREVIEW_MASK_TTL_MS = 15 * 60 * 1000;
const MAX_MASK_BYTES = 32 * 1024 * 1024;
const TOKEN = /^[0-9a-f]{64}$/;
/** One bounded, ephemeral mask per Node process. Never contains the source photo or a service key. */
export class StudioPreviewCache {
  private entry: { token: string; scope: PreviewScope; mask: Buffer; expires: number } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  clear() { if (this.timer) clearTimeout(this.timer); this.timer = null; this.entry = null; }
  put(scope: PreviewScope, mask: Buffer, now = Date.now()): string {
    if (mask.length < 1 || mask.length > MAX_MASK_BYTES || !TOKEN.test(scope.sourceSha256)) throw new Error("invalid_mask");
    this.clear();
    const token = randomBytes(32).toString("hex");
    this.entry = { token, scope: { ...scope }, mask: Buffer.from(mask), expires: now + PREVIEW_MASK_TTL_MS };
    this.timer = setTimeout(() => this.clear(), PREVIEW_MASK_TTL_MS);
    this.timer.unref?.();
    return token;
  }
  get(token: string, scope: PreviewScope, now = Date.now()): Buffer | null {
    const e = this.entry;
    if (!e) return null;
    if (e.expires <= now) { this.clear(); return null; }
    if (!TOKEN.test(token) || token !== e.token || e.scope.actorId !== scope.actorId || e.scope.machineId !== scope.machineId || e.scope.sourceId !== scope.sourceId || e.scope.sourceSha256 !== scope.sourceSha256) return null;
    return Buffer.from(e.mask);
  }
}
