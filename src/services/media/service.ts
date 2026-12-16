import { MEDIA_LIMITS } from "./buckets.ts";
import { generateImageDerivatives } from "./image-processing.ts";
import { derivativeObjectAddress, newMediaId, sourceObjectAddress } from "./object-path.ts";
import { validateMediaFile } from "./validation.ts";
import type { ImageVariant, MediaAssetRecord, MediaKind, MediaServices, Locale } from "./types.ts";

export class MediaProcessingError extends Error {
  readonly originalPreserved: boolean | null;
  readonly assetId: string | null;
  readonly reconciliationRequired: boolean;
  readonly recoveryStatus: string | null;
  constructor(message: string, originalPreserved: boolean | null, options?: ErrorOptions, assetId: string | null = null, reconciliationRequired = false, recoveryStatus: string | null = null) {
    super(message, options);
    this.originalPreserved = originalPreserved;
    this.assetId = assetId;
    this.reconciliationRequired = reconciliationRequired;
    this.recoveryStatus = recoveryStatus;
    this.name = "MediaProcessingError";
  }
}

const bestEffortRemove = async (services: MediaServices, assetId: string, object: { bucket: MediaAssetRecord["object"]["bucket"]; key: string }) => {
  try { await services.storage.remove(object); }
  catch (cleanupError) {
    throw new MediaProcessingError(`Asset ${assetId} needs manual orphan review; compensating object removal failed.`, true, { cause: cleanupError }, assetId);
  }
};

function makeRecord(input: {
  id: string;
  originalAssetId: string | null;
  mediaKind: MediaKind;
  variant: MediaAssetRecord["variant"];
  object: MediaAssetRecord["object"];
  filename: string;
  mimeType: MediaAssetRecord["mimeType"];
  sha256: string;
  byteSize: number;
  width: number | null;
  height: number | null;
  provenance: Record<string, unknown>;
}): MediaAssetRecord {
  return { ...input, processingStatus: "queued", ingestRecoveryStatus: input.mediaKind === "image" && input.variant === "original" ? "upload_pending" : "ready", reviewStatus: "draft", isPublicApproved: false };
}

/**
 * Creates an immutable private original and (for images) non-public WebP
 * derivatives. No operation here can approve or publish media.
 */
export async function ingestMedia(input: {
  services: MediaServices;
  entityId: string;
  mediaKind: MediaKind;
  bytes: Buffer;
  originalFilename: string;
  declaredMimeType?: string | null;
  provenance: Record<string, unknown>;
  approvedTransparentCutout?: boolean;
}): Promise<{ source: MediaAssetRecord; derivatives: MediaAssetRecord[] }> {
  const validated = await validateMediaFile({
    bytes: input.bytes,
    originalFilename: input.originalFilename,
    declaredMimeType: input.declaredMimeType,
    mediaKind: input.mediaKind,
  });
  if (input.approvedTransparentCutout && (input.mediaKind !== "image" || !validated.hasAlpha)) {
    throw new MediaProcessingError("Industrial background composition is only for a transparent machine cutout explicitly approved for that treatment.", false);
  }
  const sourceId = newMediaId();
  const sourceObject = sourceObjectAddress(input.mediaKind, input.entityId, sourceId, validated.sha256, validated.extension);
  const sourceRecord = makeRecord({
    id: sourceId, originalAssetId: null, mediaKind: input.mediaKind, variant: "original",
    object: sourceObject, filename: validated.originalFilename, mimeType: validated.mimeType,
    sha256: validated.sha256, byteSize: validated.byteSize, width: validated.width,
    height: validated.height, provenance: input.provenance,
  });

  const imageIngest = input.mediaKind === "image";
  if (imageIngest) {
    // Reserve identity and provenance before contacting Storage. If the process
    // stops mid-ingest, the row survives as a reconciliation record.
    try { await input.services.repository.createAsset(sourceRecord); }
    catch (error) {
      throw new MediaProcessingError("Could not confirm the image recovery reservation; Storage upload was not started.", false, { cause: error }, sourceId, true, "upload_pending");
    }
    try {
      await input.services.storage.put({ ...sourceObject, bytes: validated.bytes, contentType: validated.mimeType, cacheControl: "private, no-store" });
    } catch (error) {
      try { await input.services.repository.setProcessingStatus(sourceId, "failed"); } catch { /* reservation remains available for reconciliation */ }
      try { await input.services.repository.setIngestRecoveryStatus(sourceId, "source_outcome_unknown"); } catch { /* upload_pending accurately remains unconfirmed */ }
      throw new MediaProcessingError("Storage did not confirm the original upload; its outcome is unknown and the durable recovery record was retained.", null, { cause: error }, sourceId, true, "source_outcome_unknown");
    }
    try { await input.services.repository.setIngestRecoveryStatus(sourceId, "source_preserved"); }
    catch (error) {
      throw new MediaProcessingError("The original is stored, but its recovery status could not be advanced.", true, { cause: error }, sourceId, true, "source_preserved");
    }
  } else {
    await input.services.storage.put({ ...sourceObject, bytes: validated.bytes, contentType: validated.mimeType, cacheControl: "private, no-store" });
    try {
      await input.services.repository.createAsset(sourceRecord);
    } catch (error) {
      try { await bestEffortRemove(input.services, sourceId, sourceObject); }
      catch (compensationError) { throw compensationError; }
      throw new MediaProcessingError("Source metadata creation failed; the unregistered source object was compensated.", false, { cause: error });
    }
  }

  if (!validated.mimeType.startsWith("image/")) {
    await input.services.repository.setProcessingStatus(sourceId, "review");
    return { source: { ...sourceRecord, processingStatus: "review" }, derivatives: [] };
  }
  try { await input.services.repository.setProcessingStatus(sourceId, "processing"); }
  catch (error) {
    throw new MediaProcessingError("The original is stored, but its processing state could not be confirmed.", true, { cause: error }, sourceId, true, "source_preserved");
  }
  let generated;
  try {
    generated = await generateImageDerivatives(validated, { approvedTransparentCutout: input.approvedTransparentCutout });
  } catch (error) {
    try { await input.services.repository.setProcessingStatus(sourceId, "failed"); } catch { /* retain the source for reconciliation */ }
    if (imageIngest) try { await input.services.repository.setIngestRecoveryStatus(sourceId, "derivatives_incomplete"); } catch { /* source_preserved is still a durable record */ }
    throw new MediaProcessingError("Image derivative generation failed. The immutable source is retained for safe retry or review.", true, { cause: error }, sourceId, imageIngest, imageIngest ? "derivatives_incomplete" : null);
  }
  const derivativeRecords: MediaAssetRecord[] = [];
  try {
    for (const derivative of generated) {
      const id = newMediaId();
      const object = derivativeObjectAddress(input.mediaKind, input.entityId, sourceId, id, derivative.sha256, derivative.variant);
      const record = makeRecord({
        id, originalAssetId: sourceId, mediaKind: input.mediaKind, variant: derivative.variant,
        object, filename: `${sourceId}-${derivative.variant}.webp`, mimeType: "image/webp",
        sha256: derivative.sha256, byteSize: derivative.bytes.length,
        width: derivative.width, height: derivative.height, provenance: input.provenance,
      });
      if (imageIngest) {
        // Persist derivative metadata first so failed/ambiguous Storage writes
        // have a durable address for later reconciliation.
        await input.services.repository.createAsset(record);
        await input.services.storage.put({ ...object, bytes: derivative.bytes, contentType: "image/webp", cacheControl: "private, no-store" });
      } else {
        await input.services.storage.put({ ...object, bytes: derivative.bytes, contentType: "image/webp", cacheControl: "private, no-store" });
        try { await input.services.repository.createAsset(record); }
        catch (error) {
          await bestEffortRemove(input.services, id, object);
          throw error;
        }
      }
      derivativeRecords.push(record);
    }
    await input.services.repository.setProcessingStatus(sourceId, "review");
    for (const row of derivativeRecords) await input.services.repository.setProcessingStatus(row.id, "review");
    if (imageIngest) await input.services.repository.setIngestRecoveryStatus(sourceId, "ready");
  } catch (error) {
    try { await input.services.repository.setProcessingStatus(sourceId, "failed"); } catch { /* journal/reconcile in the repository adapter */ }
    if (imageIngest) try { await input.services.repository.setIngestRecoveryStatus(sourceId, "derivatives_incomplete"); } catch { /* preserve the last confirmed state */ }
    if (error instanceof MediaProcessingError) throw new MediaProcessingError(error.message, true, { cause: error }, sourceId, imageIngest, imageIngest ? "derivatives_incomplete" : null);
    throw new MediaProcessingError("Derivative processing failed. The original remains stored; metadata records the incomplete state for recovery.", true, { cause: error }, sourceId, imageIngest, imageIngest ? "derivatives_incomplete" : null);
  }
  return { source: { ...sourceRecord, processingStatus: "review", ingestRecoveryStatus: imageIngest ? "ready" : "ready" }, derivatives: derivativeRecords };
}

/** Only explicitly approved generated variants can receive a signed URL. */
export async function getControlledMediaUrl(input: {
  services: MediaServices;
  assetId: string;
  variant?: ImageVariant;
}): Promise<string> {
  const variant = input.variant ?? "main";
  if (variant === "branded") throw new Error("Branded drafts are private and cannot receive a public media URL.");
  const asset = await input.services.repository.findApprovedDerivative(input.assetId, variant);
  if (!asset || asset.originalAssetId === null || asset.variant !== variant || asset.reviewStatus !== "approved") {
    throw new Error("Approved public derivative was not found.");
  }
  if (asset.isPublicApproved !== true || asset.processingStatus !== "ready" || asset.mimeType !== "image/webp" || asset.object.bucket === "media-originals" || asset.object.bucket === "private-documents") {
    throw new Error("Refusing to sign an original, private document, or unapproved object.");
  }
  return input.services.storage.createSignedReadUrl(asset.object, MEDIA_SIGNED_URL_DEFAULT_SECONDS);
}

/**
 * Documents are never public. The repository must derive actor authority from
 * a verified server session and return an object only when access is allowed.
 */
export async function getAuthorizedDocumentUrl(input: {
  services: MediaServices;
  assetId: string;
  verifiedActorId: string;
}): Promise<string> {
  if (!input.verifiedActorId) throw new Error("A verified server actor is required.");
  const asset = await input.services.repository.findAuthorizedDocument(input.assetId, input.verifiedActorId);
  if (!asset || asset.variant !== "original" || !["document", "private_document"].includes(asset.mediaKind)) {
    throw new Error("Authorized document was not found.");
  }
  const expectedBucket = asset.mediaKind === "private_document" ? "private-documents" : "machine-documents";
  if (asset.object.bucket !== expectedBucket || asset.mimeType !== "application/pdf" || !asset.sha256) {
    throw new Error("Refusing to sign an object outside the approved document domain.");
  }
  return input.services.storage.createSignedReadUrl(asset.object, MEDIA_SIGNED_URL_DEFAULT_SECONDS);
}

export async function getMachineGallery(input: {
  services: MediaServices;
  machineId: string;
  locale: Locale;
}) {
  const rows = await input.services.repository.getMachineGallery(input.machineId);
  return rows
    .filter((row) => row.asset.originalAssetId === null && row.asset.variant === "original")
    .sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.sortOrder - b.sortOrder || a.asset.id.localeCompare(b.asset.id))
    .map((row) => ({
      assetId: row.asset.id,
      sortOrder: row.sortOrder,
      isMain: row.isMain,
      altText: row.altText[input.locale] ?? "",
      caption: row.caption[input.locale] ?? "",
    }));
}

/** The repository must implement this as one database transaction. */
export async function selectMainImage(services: MediaServices, machineId: string, mediaId: string, expectedVersion: number): Promise<void> {
  await services.repository.setMainImage(machineId, mediaId, expectedVersion);
}

export const MEDIA_SIGNED_URL_MAX_SECONDS = 300;
export const MEDIA_SIGNED_URL_DEFAULT_SECONDS = 180;
export const MEDIA_UPLOAD_MAX_BYTES = MEDIA_LIMITS.maxImageBytes;
