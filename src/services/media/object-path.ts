import { createHash, randomUUID } from "node:crypto";
import type { MediaKind, MediaObjectAddress } from "./types.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function newMediaId(): string {
  return randomUUID();
}

export function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function assertTrustedEntityId(entityId: string): void {
  if (!UUID.test(entityId)) throw new Error("Media entity id must be a trusted UUID.");
}

export function sourceObjectAddress(
  mediaKind: MediaKind,
  entityId: string,
  mediaId: string,
  digest: string,
  extension: string,
): MediaObjectAddress {
  assertTrustedEntityId(entityId);
  assertTrustedEntityId(mediaId);
  if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error("Invalid SHA-256 digest.");
  const bucket = mediaKind === "private_document"
    ? "private-documents"
    : mediaKind === "document"
      ? "machine-documents"
      : "media-originals";
  return { bucket, key: `${entityId.toLowerCase()}/${mediaId.toLowerCase()}/${digest}.${extension}` };
}

export function derivativeObjectAddress(
  mediaKind: MediaKind,
  entityId: string,
  sourceId: string,
  derivativeId: string,
  digest: string,
  variant: "main" | "thumbnail",
): MediaObjectAddress {
  assertTrustedEntityId(entityId);
  assertTrustedEntityId(sourceId);
  assertTrustedEntityId(derivativeId);
  if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error("Invalid SHA-256 digest.");
  const bucket = mediaKind === "category"
    ? "category-images"
    : mediaKind === "company"
      ? "company-assets"
      : mediaKind === "project"
        ? "project-images"
        : "machine-images";
  return { bucket, key: `${entityId.toLowerCase()}/${sourceId.toLowerCase()}/${derivativeId.toLowerCase()}/${variant}-${digest}.webp` };
}
