import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { getBrandingSourceEligibility, type BrandingSourceMetadata } from "./branding-source.ts";
import { sha256 } from "./object-path.ts";

export type BrandingSourceAccess =
  | { ok: true; source: BrandingSourceMetadata; originalBytes: Buffer; logoBytes: Buffer; requiresConfirmation: boolean }
  | { ok: false; reason: "not_found" | "excluded" | "confirmation_required" | "unavailable" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function loadAuthorizedBrandingSource(input: {
  client: SupabaseClient;
  machineId: string;
  sourceId: string;
  confirmUnclassified: boolean;
}): Promise<BrandingSourceAccess> {
  if (!UUID.test(input.machineId) || !UUID.test(input.sourceId)) return { ok: false, reason: "not_found" };
  try {
    const { data: proofRaw, error: proofError } = await input.client.rpc("phase083_authorized_machine_image_preview", {
      p_machine_id: input.machineId,
      p_media_id: input.sourceId,
      p_variant: "thumbnail",
    }).maybeSingle();
    const proof = proofRaw as unknown as { storage_bucket: string; storage_key: string } | null;
    if (proofError || !proof || proof.storage_bucket !== "machine-images") return { ok: false, reason: "not_found" };

    const service = createSupabaseServiceClient();
    const { data, error } = await service.from("media_assets")
      .select("id,variant_name,media_kind,storage_bucket,storage_key,mime_type,sha256,byte_size,original_filename,processing_status,ingest_recovery_status,review_status,source_provenance")
      .eq("id", input.sourceId).eq("variant_name", "original").eq("media_kind", "image")
      .eq("storage_bucket", "media-originals").is("deleted_at", null).maybeSingle();
    if (error || !data) return { ok: false, reason: "not_found" };
    const source = data as BrandingSourceMetadata;
    const eligibility = getBrandingSourceEligibility(source);
    if (eligibility === "excluded") return { ok: false, reason: "excluded" };
    if (eligibility === "requires_confirmation" && !input.confirmUnclassified) return { ok: false, reason: "confirmation_required" };
    if (!source.storage_key || source.storage_key.startsWith("/") || source.storage_key.includes("..")
      || source.byte_size > 20 * 1024 * 1024) return { ok: false, reason: "excluded" };

    const { data: file, error: downloadError } = await service.storage.from("media-originals").download(source.storage_key);
    if (downloadError || !file) return { ok: false, reason: "unavailable" };
    const originalBytes = Buffer.from(await file.arrayBuffer());
    if (originalBytes.length !== Number(source.byte_size) || sha256(originalBytes) !== source.sha256.trim().toLowerCase()) {
      return { ok: false, reason: "unavailable" };
    }
    const logoBytes = await readFile(join(process.cwd(), "public", "images", "brand", "logo-vector.svg"));
    return { ok: true, source, originalBytes, logoBytes, requiresConfirmation: eligibility === "requires_confirmation" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
