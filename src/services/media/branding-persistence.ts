import { sha256 } from "./object-path.ts";

export type BrandingObjectStore = {
  upload(path: string, bytes: Buffer, options: { contentType: "image/webp"; cacheControl: string; upsert: boolean }): Promise<{ error: unknown | null }>;
  download(path: string): Promise<{ data: { arrayBuffer(): Promise<ArrayBuffer> } | null; error: unknown | null }>;
};

export type BrandingObjectWriteResult =
  | { ok: true; sha256: string; byteSize: number }
  | { ok: false; reason: "upload_failed" | "verification_failed" };

/** Confirms an existing private derivative is present and byte-for-byte intact. */
export async function verifyStoredBrandingObject(input: {
  store: Pick<BrandingObjectStore, "download">;
  path: string;
  expectedByteSize: number;
  expectedSha256: string;
}): Promise<BrandingObjectWriteResult> {
  try {
    const stored = await input.store.download(input.path);
    if (stored.error || !stored.data) return { ok: false, reason: "verification_failed" };
    const actual = Buffer.from(await stored.data.arrayBuffer());
    const actualSha256 = sha256(actual);
    if (actual.length !== input.expectedByteSize || actualSha256 !== input.expectedSha256) {
      return { ok: false, reason: "verification_failed" };
    }
    return { ok: true, sha256: actualSha256, byteSize: actual.length };
  } catch {
    return { ok: false, reason: "verification_failed" };
  }
}

/** Uploads an idempotent private derivative, then reads it back and verifies the bytes before completion. */
export async function uploadAndVerifyBrandingObject(input: {
  store: BrandingObjectStore;
  path: string;
  expectedBytes: Buffer;
  expectedSha256: string;
}): Promise<BrandingObjectWriteResult> {
  try {
    const uploaded = await input.store.upload(input.path, input.expectedBytes, {
      contentType: "image/webp", cacheControl: "0", upsert: true,
    });
    if (uploaded.error) return { ok: false, reason: "upload_failed" };
  } catch {
    return { ok: false, reason: "upload_failed" };
  }
  try {
    const stored = await input.store.download(input.path);
    if (stored.error || !stored.data) return { ok: false, reason: "verification_failed" };
    const actual = Buffer.from(await stored.data.arrayBuffer());
    const actualSha256 = sha256(actual);
    if (actual.length !== input.expectedBytes.length || actualSha256 !== input.expectedSha256) {
      return { ok: false, reason: "verification_failed" };
    }
    return { ok: true, sha256: actualSha256, byteSize: actual.length };
  } catch {
    return { ok: false, reason: "verification_failed" };
  }
}
