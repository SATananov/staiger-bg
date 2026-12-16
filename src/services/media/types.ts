import type { MediaBucketId } from "./buckets.ts";

export type MediaKind = "image" | "document" | "private_document" | "company" | "project" | "category";
export type ImageVariant = "main" | "thumbnail" | "branded";
export type SupportedMediaMime = "image/jpeg" | "image/png" | "image/webp" | "application/pdf";
export type Locale = "bg-BG" | "en-GB" | "el-GR" | "sr-Latn-RS";

export interface ValidatedMediaFile {
  bytes: Buffer;
  originalFilename: string;
  mimeType: SupportedMediaMime;
  extension: "jpg" | "png" | "webp" | "pdf";
  sha256: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  hasAlpha: boolean;
}

export interface MediaObjectAddress {
  bucket: MediaBucketId;
  key: string;
}

export interface MediaAssetRecord {
  id: string;
  originalAssetId: string | null;
  mediaKind: MediaKind;
  variant: "original" | ImageVariant;
  object: MediaObjectAddress;
  filename: string;
  mimeType: SupportedMediaMime;
  sha256: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  provenance: Record<string, unknown>;
  processingStatus: "queued" | "processing" | "review" | "ready" | "failed";
  ingestRecoveryStatus?: "upload_pending" | "source_outcome_unknown" | "source_preserved" | "derivatives_incomplete" | "ready";
  reviewStatus: "draft" | "in_review" | "approved" | "rejected";
  isPublicApproved: boolean;
}

export interface StoredObjectInput extends MediaObjectAddress {
  bytes: Buffer;
  contentType: SupportedMediaMime;
  cacheControl: string;
}

export interface MediaStoragePort {
  put(input: StoredObjectInput): Promise<void>;
  remove(object: MediaObjectAddress): Promise<void>;
  createSignedReadUrl(object: MediaObjectAddress, expiresInSeconds: number): Promise<string>;
}

export interface MediaRepositoryPort {
  createAsset(record: MediaAssetRecord): Promise<void>;
  setProcessingStatus(assetId: string, status: "processing" | "review" | "failed"): Promise<void>;
  setIngestRecoveryStatus(assetId: string, status: "source_outcome_unknown" | "source_preserved" | "derivatives_incomplete" | "ready"): Promise<void>;
  findApprovedDerivative(assetId: string, variant: Exclude<ImageVariant, "branded">): Promise<MediaAssetRecord | null>;
  findAuthorizedDocument(assetId: string, verifiedActorId: string): Promise<MediaAssetRecord | null>;
  getMachineGallery(machineId: string): Promise<Array<{
    asset: MediaAssetRecord;
    sortOrder: number;
    isMain: boolean;
    altText: Partial<Record<Locale, string>>;
    caption: Partial<Record<Locale, string>>;
  }>>;
  setMainImage(machineId: string, mediaId: string, expectedVersion: number): Promise<void>;
}

export interface MediaServices {
  storage: MediaStoragePort;
  repository: MediaRepositoryPort;
}
