import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { MediaAssetRecord, MediaServices, MediaStoragePort, MediaRepositoryPort, SupportedMediaMime } from "./types.ts";
import type { MediaBucketId } from "./buckets.ts";
import type { ImageVariant } from "./types.ts";

type MediaRow = {
  id: string;
  original_asset_id: string | null;
  media_kind: MediaAssetRecord["mediaKind"];
  variant_name: MediaAssetRecord["variant"];
  storage_bucket: MediaBucketId;
  storage_key: string;
  original_filename: string;
  mime_type: SupportedMediaMime;
  sha256: string;
  byte_size: number;
  width_px: number | null;
  height_px: number | null;
  source_provenance: Record<string, unknown>;
  processing_status: MediaAssetRecord["processingStatus"];
  ingest_recovery_status: NonNullable<MediaAssetRecord["ingestRecoveryStatus"]>;
  review_status: MediaAssetRecord["reviewStatus"];
  is_public_approved: boolean;
};

function fromRow(row: MediaRow): MediaAssetRecord {
  return {
    id: row.id,
    originalAssetId: row.original_asset_id,
    mediaKind: row.media_kind,
    variant: row.variant_name,
    object: { bucket: row.storage_bucket, key: row.storage_key },
    filename: row.original_filename,
    mimeType: row.mime_type,
    sha256: row.sha256,
    byteSize: Number(row.byte_size),
    width: row.width_px,
    height: row.height_px,
    provenance: row.source_provenance ?? {},
    processingStatus: row.processing_status,
    ingestRecoveryStatus: row.ingest_recovery_status,
    reviewStatus: row.review_status,
    isPublicApproved: row.is_public_approved,
  };
}

function failIf(error: { message: string } | null): void {
  if (error) throw new Error("Supabase media operation failed.", { cause: error.message });
}

class SupabaseMediaStorage implements MediaStoragePort {
  constructor(private readonly service: SupabaseClient) {}

  async put(input: Parameters<MediaStoragePort["put"]>[0]): Promise<void> {
    const { error } = await this.service.storage.from(input.bucket).upload(input.key, input.bytes, {
      contentType: input.contentType,
      cacheControl: "0",
      upsert: false,
    });
    failIf(error);
  }

  async remove(object: Parameters<MediaStoragePort["remove"]>[0]): Promise<void> {
    const { error } = await this.service.storage.from(object.bucket).remove([object.key]);
    failIf(error);
  }

  async createSignedReadUrl(object: Parameters<MediaStoragePort["createSignedReadUrl"]>[0], expiresInSeconds: number): Promise<string> {
    if (!Number.isInteger(expiresInSeconds) || expiresInSeconds < 1 || expiresInSeconds > 300) {
      throw new Error("Signed media access must expire within five minutes.");
    }
    const { data, error } = await this.service.storage.from(object.bucket).createSignedUrl(object.key, expiresInSeconds);
    failIf(error);
    if (!data?.signedUrl) throw new Error("Storage did not return a signed URL.");
    return data.signedUrl;
  }
}

class SupabaseMediaRepository implements MediaRepositoryPort {
  private readonly mediaKinds = new Map<string, MediaAssetRecord["mediaKind"]>();
  constructor(private readonly requestClient: SupabaseClient) {}

  async createAsset(record: MediaAssetRecord): Promise<void> {
    const values = {
      id: record.id,
      storage_key: record.object.key,
      storage_bucket: record.object.bucket,
      sha256: record.sha256,
      mime_type: record.mimeType,
      byte_size: record.byteSize,
      media_kind: record.mediaKind,
      original_asset_id: record.originalAssetId,
      review_status: record.reviewStatus,
      is_public_approved: false,
      original_filename: record.filename,
      width_px: record.width,
      height_px: record.height,
      processing_status: record.processingStatus,
      ingest_recovery_status: record.ingestRecoveryStatus ?? "ready",
      variant_name: record.variant,
      source_provenance: record.provenance,
    };
    if (record.mediaKind === "image") {
      const machineId = record.provenance.entity_id;
      if (typeof machineId !== "string") throw new Error("Machine image provenance is required.");
      const { error } = await this.requestClient.rpc("phase083_register_machine_image", {
        p_machine_id: machineId,
        p_asset: values,
      });
      failIf(error);
    } else {
      const { data, error } = await this.requestClient.from("media_assets").insert(values).select("id").single();
      failIf(error);
      if (!data?.id) throw new Error("Media metadata was not persisted.");
    }
    this.mediaKinds.set(record.id, record.mediaKind);
  }

  async setProcessingStatus(assetId: string, status: "processing" | "review" | "failed"): Promise<void> {
    if (this.mediaKinds.get(assetId) === "image") {
      const { error } = await this.requestClient.rpc("phase083_set_machine_image_processing_status", { p_asset_id: assetId, p_status: status });
      failIf(error);
      return;
    }
    const { data, error } = await this.requestClient.from("media_assets").update({ processing_status: status }).eq("id", assetId).select("id").maybeSingle();
    failIf(error);
    if (!data?.id) throw new Error("Media processing state was not updated.");
  }

  async setIngestRecoveryStatus(assetId: string, status: "source_outcome_unknown" | "source_preserved" | "derivatives_incomplete" | "ready"): Promise<void> {
    const { error } = await this.requestClient.rpc("phase083_set_machine_image_recovery_status", {
      p_asset_id: assetId, p_status: status,
    });
    failIf(error);
  }

  async findApprovedDerivative(assetId: string, variant: Exclude<ImageVariant, "branded">): Promise<MediaAssetRecord | null> {
    const { data, error } = await this.requestClient.rpc("phase06_approved_media_object", {
      p_asset_id: assetId,
      p_variant: variant,
    }).maybeSingle();
    failIf(error);
    const row = data as { asset_id: string; variant: ImageVariant; bucket_id: MediaBucketId; object_key: string; mime_type: SupportedMediaMime; byte_size: number } | null;
    if (!row) return null;
    return {
      id: row.asset_id,
      originalAssetId: assetId,
      mediaKind: "image",
      variant: row.variant,
      object: { bucket: row.bucket_id, key: row.object_key },
      filename: `${assetId}-${row.variant}.webp`,
      mimeType: row.mime_type,
      sha256: "",
      byteSize: Number(row.byte_size),
      width: null,
      height: null,
      provenance: {},
      processingStatus: "ready",
      reviewStatus: "approved",
      isPublicApproved: true,
    };
  }

  async findAuthorizedDocument(assetId: string, verifiedActorId: string): Promise<MediaAssetRecord | null> {
    const { data: userResult, error: userError } = await this.requestClient.auth.getUser();
    failIf(userError);
    if (!userResult.user || userResult.user.id !== verifiedActorId) return null;
    const { data, error } = await this.requestClient.rpc("phase06_authorized_document_object", {
      p_asset_id: assetId,
    }).maybeSingle();
    failIf(error);
    if (!data) return null;
    const { data: row, error: rowError } = await this.requestClient.from("media_assets").select("*").eq("id", assetId).maybeSingle();
    failIf(rowError);
    if (!row) return null;
    return fromRow(row as MediaRow);
  }

  async getMachineGallery(machineId: string): ReturnType<MediaRepositoryPort["getMachineGallery"]> {
    const { data: relations, error } = await this.requestClient.from("machine_media")
      .select("media_id,sort_order,is_main,alt_text_by_locale,caption_by_locale")
      .eq("machine_id", machineId).is("deleted_at", null).order("sort_order");
    failIf(error);
    const ids = (relations ?? []).map((row) => row.media_id);
    if (ids.length === 0) return [];
    const { data: assets, error: assetError } = await this.requestClient.from("media_assets").select("*").in("id", ids);
    failIf(assetError);
    const byId = new Map((assets ?? []).map((row) => [row.id, fromRow(row as MediaRow)]));
    return (relations ?? []).flatMap((relation) => {
      const asset = byId.get(relation.media_id);
      if (!asset) return [];
      return [{
        asset,
        sortOrder: relation.sort_order,
        isMain: relation.is_main,
        altText: relation.alt_text_by_locale ?? {},
        caption: relation.caption_by_locale ?? {},
      }];
    });
  }

  async setMainImage(machineId: string, mediaId: string, expectedVersion: number): Promise<void> {
    const { error } = await this.requestClient.rpc("phase081_set_main_image", {
      p_machine_id: machineId,
      p_media_id: mediaId,
      p_expected_version: expectedVersion,
    });
    failIf(error);
  }
}

export function createSupabaseMediaServices(input: {
  requestClient: SupabaseClient;
  serviceClient: SupabaseClient;
}): MediaServices {
  return {
    storage: new SupabaseMediaStorage(input.serviceClient),
    repository: new SupabaseMediaRepository(input.requestClient),
  };
}
