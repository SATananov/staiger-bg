import "server-only";
import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseMediaServices } from "@/services/media/supabase-adapter.ts";
import { ingestMedia } from "@/services/media/service.ts";
import { validateMediaFile } from "@/services/media/validation.ts";
import { assertM09LocalRuntime, M09_ARCHIVE_SHA256, loadM09Pilot, type PilotListing } from "./m09-pilot.ts";

const LOCAL_API = "http://127.0.0.1:56321";
const imageMime: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function localServiceClient() {
  assertM09LocalRuntime();
  return createClient(LOCAL_API, process.env.M09_IMPORT_LOCAL_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

function checked<T>(data: T | null, error: { message: string; code?: string } | null): T {
  if (error) throw new Error(`${error.code ?? "supabase_error"}: ${error.message}`);
  if (data === null) throw new Error("supabase returned no data");
  return data;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error
    && typeof error.message === "string") return error.message;
  return fallback;
}

async function mapSource(client: SupabaseClient, table: string, id: string, kind: string, targetId: string, record: Record<string, unknown>) {
  const { data, error } = await client.rpc("phase10_legacy_map_source", {
    p_archive_sha256: M09_ARCHIVE_SHA256, p_source_table: table, p_source_record_id: id,
    p_target_kind: kind, p_target_id: targetId, p_source_record: record,
  });
  checked(data, error);
}

async function ensureCategory(client: SupabaseClient, source: Record<string, unknown>): Promise<string> {
  const category = source as { slug: string; category_id: string; names: { bg: string } };
  const { data: found, error: readError } = await client.from("categories").select("id").eq("slug", category.slug).maybeSingle();
  if (readError) throw new Error(`category_lookup_failed:${readError.message}`);
  let id = found?.id as string | undefined;
  if (!id) {
    const { data, error } = await client.rpc("phase082_save_category", {
      p_category_id: null, p_slug: category.slug, p_is_active: false, p_sort_order: 900,
      p_translations: [{ locale: "bg-BG", name: category.names.bg }],
    });
    id = checked(data, error) as string;
  }
  // Machine validation requires an active category. Imported listings themselves
  // remain drafts; category activation only makes the taxonomy selectable.
  const { error: activateError } = await client.rpc("phase082_save_category", {
    p_category_id: id, p_slug: category.slug, p_is_active: true, p_sort_order: 900,
    p_translations: [{ locale: "bg-BG", name: category.names.bg }],
  });
  if (activateError) throw new Error(`category_activation_failed:${activateError.message}`);
  await mapSource(client, "categories", category.category_id, "category", id, category);
  return id;
}

async function ensureDefinition(client: SupabaseClient, categoryId: string, source: Record<string, unknown>, categorySourceId: string): Promise<{ id: string; kind: string; unit: string | null }> {
  const definition = source as { source_evidence?: { system_key?: string; labels?: { bg?: string }; source_labels?: string[] }; system_key?: string; canonical_unit?: string; value_type: string; definition_id: string };
  const evidence = definition.source_evidence ?? {};
  const stableKey = String(definition.system_key ?? evidence.system_key ?? "").toLowerCase();
  const label = String(evidence.labels?.bg ?? evidence.source_labels?.[0] ?? "").trim();
  const unit = typeof definition.canonical_unit === "string" && definition.canonical_unit ? definition.canonical_unit : null;
  if (!/^[a-z][a-z0-9_]{0,80}$/.test(stableKey) || !label) throw new Error("unresolved_specification_definition");
  const sourceType = String(definition.value_type);
  const kind = sourceType === "numeric" || sourceType === "decimal" ? "decimal" : sourceType;
  if (!["text", "integer", "decimal", "boolean"].includes(kind)) throw new Error(`unsupported_specification_type:${sourceType}`);
  const { data: existing, error: readError } = await client.from("specification_definitions")
    .select("id,value_kind,unit_code").eq("category_id", categoryId).eq("stable_key", stableKey).maybeSingle();
  if (readError) throw new Error(`definition_lookup_failed:${readError.message}`);
  let id = existing?.id as string | undefined;
  if (existing && (existing.value_kind !== kind || (existing.unit_code ?? null) !== unit)) throw new Error(`definition_conflict:${stableKey}`);
  if (!id) {
    const { data, error } = await client.rpc("phase082_save_specification_definition", {
      p_definition_id: null, p_category_id: categoryId, p_stable_key: stableKey, p_value_kind: kind, p_unit_code: unit,
      p_is_required: false, p_is_active: true, p_sort_order: 900, p_allowed_values: [], p_allowed_units: unit ? [unit] : [],
      p_minimum_value: null, p_maximum_value: null, p_translations: [{ locale: "bg-BG", label }],
    });
    id = checked(data, error) as string;
  }
  await mapSource(client, "specification_definitions", `${definition.definition_id}:${categorySourceId}`, "specification_definition", id, source);
  return { id, kind, unit };
}

async function currentMachineVersion(client: SupabaseClient, machineId: string): Promise<number> {
  const { data, error } = await client.from("machines").select("row_version").eq("id", machineId).maybeSingle();
  if (error || !data) throw new Error(`machine_version_unavailable:${error?.message ?? "missing"}`);
  return Number(data.row_version);
}

async function importImage(client: SupabaseClient, machineId: string, userId: string, listing: PilotListing, item: PilotListing["media"][number]) {
  const extension = item.asset.archive_path.split(".").pop()?.toLowerCase() ?? "";
  const mime = imageMime[extension];
  if (!mime) throw new Error("unsupported_source_image_format");
  const hash = String(item.asset.content_sha256 ?? "");
  const { data: duplicate, error: duplicateError } = await client.rpc("phase083_find_reusable_image_by_hash", { p_machine_id: machineId, p_sha256: hash });
  if (duplicateError) throw new Error(`image_duplicate_check_failed:${duplicateError.message}`);
  let assetId = typeof duplicate === "string" ? duplicate : null;
  if (!assetId) {
    const { data: shared, error: sharedError } = await client.from("media_assets").select("id")
      .eq("sha256", hash).eq("media_kind", "image").eq("variant_name", "original")
      .eq("storage_bucket", "media-originals").in("processing_status", ["review", "ready"])
      .neq("review_status", "rejected").is("deleted_at", null).limit(1).maybeSingle();
    if (sharedError) throw new Error(`image_global_duplicate_check_failed:${sharedError.message}`);
    assetId = shared?.id ?? null;
  }
  if (!assetId) {
    const services = createSupabaseMediaServices({ requestClient: client, serviceClient: localServiceClient() });
    const result = await ingestMedia({ services, entityId: machineId, mediaKind: "image", bytes: item.bytes,
      originalFilename: `M09-${listing.source.listing_id}.${extension}`, declaredMimeType: mime,
      provenance: { source: "m09_pilot", source_archive_sha256: M09_ARCHIVE_SHA256, source_table: "media_assets",
        source_record_id: item.asset.media_asset_id, source_url: item.reference.original_url,
        source_media_classification: item.reference.source_evidence?.content_role ?? null,
        source_order: item.reference.source_order ?? item.reference.source_evidence?.source_manifest_order ?? null,
        source_position: item.reference.source_evidence?.position ?? null,
        entity_kind: "machine", entity_id: machineId, uploaded_by: userId },
    });
    assetId = result.source.id;
  }
  const { error: attachError } = await client.rpc("phase083_attach_machine_image", {
    p_machine_id: machineId, p_media_id: assetId, p_expected_version: await currentMachineVersion(client, machineId),
  });
  if (attachError) throw new Error(`image_association_failed:${attachError.message}`);
  await mapSource(client, "media_assets", item.asset.media_asset_id, "image", assetId, item.asset);
  return assetId;
}

async function importPdf(client: SupabaseClient, serviceClient: ReturnType<typeof localServiceClient>, machineId: string, item: PilotListing["media"][number], title: string) {
  const filename = `M09-${item.asset.media_asset_id}.pdf`;
  const valid = await validateMediaFile({ bytes: item.bytes, originalFilename: filename, declaredMimeType: "application/pdf", mediaKind: "document" });
  const assetId = String(item.asset.media_asset_id);
  const key = `${machineId}/${assetId}/${valid.sha256}.pdf`;
  let version: { id: string; family_id: string } | null = null;
  const { data: previous, error: previousError } = await client.from("technical_document_versions").select("id,family_id").eq("media_asset_id", assetId).maybeSingle();
  if (previousError) throw new Error(`document_lookup_failed:${previousError.message}`);
  version = previous as typeof version;
  if (!version) {
    const { data, error } = await client.rpc("phase084_register_document_asset", {
      p_machine_id: machineId,
      p_asset: { id: assetId, sha256: valid.sha256, storage_key: key, mime_type: "application/pdf", byte_size: valid.byteSize,
        variant_name: "original", original_filename: filename, storage_bucket: "machine-documents", media_kind: "document" },
      p_metadata: { classification: "other_technical_documentation", document_language: "bg-BG",
        title_by_locale: { "bg-BG": `M09 документ — ${title}` }, description_by_locale: {},
        access_classification: "internal", version_label: "M09 archive" }, p_family_id: null,
    });
    const registered = checked(data, error) as Array<{ family_id: string; version_id: string }>;
    version = { id: registered[0].version_id, family_id: registered[0].family_id };
  }
  const { data: assetRow, error: assetError } = await client.from("media_assets").select("sha256,storage_key,processing_status,ingest_recovery_status").eq("id", assetId).maybeSingle();
  if (assetError || !assetRow || assetRow.sha256 !== valid.sha256 || !assetRow.storage_key) throw new Error("document_source_identity_conflict");
  // One source PDF may be associated with multiple listings. Its source asset
  // and Storage key are global; only the machine_documents link is per machine.
  const storedKey = assetRow.storage_key;
  const object = await serviceClient.storage.from("machine-documents").download(storedKey);
  if (object.error || !object.data) {
    const { error } = await serviceClient.storage.from("machine-documents").upload(storedKey, valid.bytes, { contentType: "application/pdf", cacheControl: "0", upsert: true });
    if (error) throw new Error(`document_storage_failed:${error.message}`);
  }
  if (assetRow.ingest_recovery_status !== "ready") {
    const { error: preserveError } = await client.rpc("phase084_set_document_ingest_status", { p_asset_id: assetId, p_processing: "processing", p_recovery: "source_preserved" });
    if (preserveError && assetRow.ingest_recovery_status !== "source_preserved") throw new Error(`document_recovery_failed:${preserveError.message}`);
    const { error: readyError } = await client.rpc("phase084_set_document_ingest_status", { p_asset_id: assetId, p_processing: "review", p_recovery: "ready" });
    if (readyError) throw new Error(`document_ready_failed:${readyError.message}`);
  }
  const { error: attachError } = await client.rpc("phase084_attach_machine_document", {
    p_machine_id: machineId, p_version_id: version!.id, p_expected_version: await currentMachineVersion(client, machineId), p_editor_manageable: false,
  });
  if (attachError) throw new Error(`document_association_failed:${attachError.message}`);
  await mapSource(client, "media_assets", item.asset.media_asset_id, "document", assetId, item.asset);
}

export async function previewM09Pilot(client: SupabaseClient, full = false) {
  const plan = await loadM09Pilot({ full, metadataOnly: true });
  const { data: status, error } = await client.rpc("phase10_legacy_import_status", { p_archive_sha256: M09_ARCHIVE_SHA256 });
  if (error) throw new Error(`import_status_unavailable:${error.message}`);
  const categoryIds = new Set(plan.categories.map((row) => row.category_id));
  const images = plan.listings.reduce((n, item) => n + item.media.filter((x) => x.reference.reference_kind === "image").length, 0);
  const documents = plan.listings.reduce((n, item) => n + item.media.filter((x) => x.reference.reference_kind === "pdf").length, 0);
  const specificationRows = plan.listings.reduce((n, item) => n + item.specifications.length, 0);
  return { mode: "dry_run", archive_sha256: M09_ARCHIVE_SHA256, unresolved: plan.unresolved,
    totals: { listings: plan.total, categories: categoryIds.size, rentals: plan.listings.filter((x) => x.source.direction === "rent").length,
      sales: plan.listings.filter((x) => x.source.direction !== "rent").length, specificationRows, images, documents },
    listings: plan.listings.map(({ source, category, specifications, media }) => ({ source_listing_id: source.listing_id,
      source_identity_id: source.source_identity_id, direction: source.direction, title: source.title, category: category.slug,
      identity: "provisional; no merge", specification_rows: specifications.length,
      images: media.filter((x) => x.reference.reference_kind === "image").length,
      documents: media.filter((x) => x.reference.reference_kind === "pdf").length })), status };
}

export async function diagnoseM09PilotPdfs() {
  assertM09LocalRuntime();
  const plan = await loadM09Pilot();
  const pdfs = [];
  for (const listing of plan.listings) {
    for (const item of listing.media.filter((media) => media.reference.reference_kind === "pdf")) {
      const sourceSha256 = createHash("sha256").update(item.bytes).digest("hex");
      try {
        const valid = await validateMediaFile({ bytes: item.bytes, originalFilename: `M09-${item.asset.media_asset_id}.pdf`,
          declaredMimeType: "application/pdf", mediaKind: "document" });
        pdfs.push({ source_listing_id: listing.source.listing_id, title: listing.source.title,
          bytes: item.bytes.length, buffer: Buffer.isBuffer(item.bytes), source_sha256: sourceSha256,
          manifest_sha256: item.asset.content_sha256 ?? null, validated_sha256: valid.sha256,
          validation: "accepted" as const, matches_source: sourceSha256 === valid.sha256 });
      } catch (error) {
        pdfs.push({ source_listing_id: listing.source.listing_id, title: listing.source.title,
          bytes: item.bytes.length, buffer: Buffer.isBuffer(item.bytes), source_sha256: sourceSha256,
          manifest_sha256: item.asset.content_sha256 ?? null,
          validation: "rejected" as const, error: error instanceof Error ? error.message : "PDF validation failed." });
      }
    }
  }
  return { runtime: { node: process.version, platform: process.platform, arch: process.arch, validator: "pdfjs-dist via validateMediaFile" }, pdfs };
}

/** Recover only absent PDF machine associations; never recreates or saves the dossiers. */
export async function retryM09PilotDocuments(client: SupabaseClient) {
  assertM09LocalRuntime();
  const { data: identity, error: identityError } = await client.rpc("phase10_legacy_import_status", { p_archive_sha256: M09_ARCHIVE_SHA256 });
  if (identityError || identity?.database !== "postgres" || Number(identity?.migrations) !== 19) throw new Error("local_database_identity_mismatch");
  const serviceClient = localServiceClient();
  const plan = await loadM09Pilot();
  const outcomes: Array<Record<string, unknown>> = [];
  for (const listing of plan.listings) {
    const direction = listing.source.direction === "rent" ? "rental" : "sale";
    const payload = listing.source.source_payload ?? {};
    const catalogNumber = `M09-${payload.legacy_product_id}-${direction === "rental" ? "R" : "S"}`.slice(0, 80);
    const { data: machine, error: machineError } = await client.from("machines")
      .select("id,catalog_number,publication_status,identity_state").eq("catalog_number", catalogNumber).maybeSingle();
    if (machineError || !machine || machine.publication_status !== "draft" || machine.identity_state !== "provisional") {
      outcomes.push({ source_listing_id: listing.source.listing_id, title: listing.source.title, result: "failed",
        error: machineError?.message ?? "existing_draft_machine_not_found" });
      continue;
    }
    for (const item of listing.media.filter((media) => media.reference.reference_kind === "pdf")) {
      try {
        const { data: previous, error: previousError } = await client.from("technical_document_versions")
          .select("id,family_id").eq("media_asset_id", item.asset.media_asset_id).maybeSingle();
        if (previousError) throw new Error(`document_lookup_failed:${previousError.message}`);
        if (previous) {
          const { data: association, error: associationError } = await client.from("machine_documents")
            .select("id").eq("machine_id", machine.id).eq("document_family_id", previous.family_id).is("deleted_at", null).maybeSingle();
          if (associationError) throw new Error(`document_association_lookup_failed:${associationError.message}`);
          if (association) {
            outcomes.push({ source_listing_id: listing.source.listing_id, title: listing.source.title,
              result: "already_associated", media_asset_id: item.asset.media_asset_id });
            continue;
          }
        }
        await importPdf(client, serviceClient, machine.id, item, String(listing.source.title).slice(0, 240));
        outcomes.push({ source_listing_id: listing.source.listing_id, title: listing.source.title,
          result: "associated", media_asset_id: item.asset.media_asset_id,
          sha256: createHash("sha256").update(item.bytes).digest("hex") });
      } catch (error) {
        outcomes.push({ source_listing_id: listing.source.listing_id, title: listing.source.title,
          result: "failed", media_asset_id: item.asset.media_asset_id,
          error: error instanceof Error ? error.message : "document_retry_failed" });
      }
    }
  }
  return { runtime: { database: "postgres", migrations: 19 }, outcomes };
}

export async function importM09Pilot(client: SupabaseClient, userId: string, options: { offset?: number; limit?: number; full?: boolean } = {}) {
  assertM09LocalRuntime();
  const { data: identity, error: identityError } = await client.rpc("phase10_legacy_import_status", { p_archive_sha256: M09_ARCHIVE_SHA256 });
  if (identityError || identity?.database !== "postgres" || Number(identity?.migrations) !== 19) {
    throw new Error("local_database_identity_mismatch");
  }
  const serviceClient = localServiceClient();
  const plan = await loadM09Pilot(options);
  const result = { imported: 0, already_imported: 0, categories: 0, definitions: 0, specifications: 0, images: 0, documents: 0, unresolved: plan.unresolved, failed: [] as Array<{ listing: string; error: string }>, media_failures: [] as Array<{ listing: string; media: string; kind: string; error: string }> };
  const categoryIds = new Set<string>();
  const definitionIds = new Set<string>();
  const outcomes: Array<{ source_listing_id: string; title: string; direction: string; result: "imported" | "already_imported" | "failed"; error?: string }> = [];
  if (options.full && (options.offset ?? 0) === 0) {
    for (const category of plan.categories) {
      try {
        const categoryId = await ensureCategory(client, category);
        if (!categoryIds.has(categoryId)) { categoryIds.add(categoryId); result.categories++; }
      } catch (error) {
        result.failed.push({ listing: `category:${category.category_id}`, error: error instanceof Error ? error.message : "category_import_failed" });
      }
    }
  }
  for (const listing of plan.listings) {
    try {
      const direction = listing.source.direction === "rent" ? "rental" : "sale";
      const categoryId = await ensureCategory(client, listing.category);
      if (!categoryIds.has(categoryId)) { categoryIds.add(categoryId); result.categories++; }
      const definitions = new Map<string, { id: string; kind: string; unit: string | null }>();
      const values: Array<Record<string, unknown>> = [];
      for (const spec of listing.specifications) {
        try {
          if (!spec.normalized || !spec.definition || spec.normalized.status !== "normalized") { result.unresolved++; continue; }
          const definition = await ensureDefinition(client, categoryId, spec.definition, listing.category.category_id);
          definitions.set(spec.definition.definition_id, definition);
          if (!definitionIds.has(definition.id)) { definitionIds.add(definition.id); result.definitions++; }
          const normalized = spec.normalized;
          const value: Record<string, unknown> = { definition_id: definition.id, raw_value: spec.source.original_value,
            value_unit: normalized.canonical_unit ?? definition.unit };
          if (definition.kind === "decimal" && normalized.value_numeric !== null) value.decimal_value = normalized.value_numeric;
          else if (definition.kind === "integer" && normalized.value_numeric !== null && /^-?\d+$/.test(String(normalized.value_numeric))) value.integer_value = normalized.value_numeric;
          else if (definition.kind === "text" && normalized.value_text !== null) value.text_value = normalized.value_text;
          else if (definition.kind === "boolean" && normalized.value_boolean !== null) value.boolean_value = normalized.value_boolean;
          else { result.unresolved++; continue; }
          values.push(value);
        } catch { result.unresolved++; }
      }
      const payload = listing.source.source_payload ?? {};
      const title = String(listing.source.title).slice(0, 240);
      const code = `M09-${payload.legacy_product_id}-${direction === "rental" ? "R" : "S"}`.slice(0, 80);
      const dossier = { catalog_number: code, category_id: categoryId, manufacturer_id: null,
        model: typeof payload.model === "string" ? payload.model.slice(0, 160) : null, condition: "unknown", title,
        description: null, serial_action: "unchanged", offerings: [{ kind: direction, listing_code: code, title,
          description: "", commercial_action: "unchanged" }] };
      const { data: saved, error: saveError } = await client.rpc("phase10_legacy_import_dossier", {
        p_archive_sha256: M09_ARCHIVE_SHA256, p_listing_source_id: listing.source.listing_id,
        p_source_identity_id: listing.source.source_identity_id, p_source_record: listing.source, p_dossier: dossier,
      });
      const savedRow = checked(saved, saveError) as Array<{ machine_id: string; listing_id: string; already_imported: boolean }>;
      const machineId = savedRow[0].machine_id;
      if (savedRow[0].already_imported) result.already_imported++; else result.imported++;
      if (values.length) {
        const { error: specError } = await client.rpc("phase082_save_machine_specifications", {
          p_machine_id: machineId, p_expected_version: await currentMachineVersion(client, machineId), p_values: values,
        });
        if (specError) throw new Error(`specifications_failed:${specError.message}`);
        result.specifications += values.length;
      }
      for (const spec of listing.specifications) if (spec.normalized && spec.definition) {
        const def = definitions.get(spec.definition.definition_id);
        if (def) {
          try { await mapSource(client, "specification_source_rows", spec.source.specification_value_id, "specification_value", def.id, spec.source); }
          catch { result.unresolved++; }
        }
      }
      for (const item of listing.media) {
        try {
          if (item.reference.reference_kind === "image") { await importImage(client, machineId, userId, listing, item); result.images++; }
          else if (item.reference.reference_kind === "pdf") { await importPdf(client, serviceClient, machineId, item, title); result.documents++; }
        } catch (error) {
          result.media_failures.push({ listing: listing.source.listing_id, media: item.asset.media_asset_id,
            kind: item.reference.reference_kind, error: error instanceof Error ? error.message : "unknown_media_error" });
          result.unresolved++;
        }
      }
      outcomes.push({ source_listing_id: listing.source.listing_id, title, direction, result: savedRow[0].already_imported ? "already_imported" : "imported" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown_error";
      result.failed.push({ listing: listing.source.listing_id, error: message });
      outcomes.push({ source_listing_id: listing.source.listing_id, title: listing.source.title, direction: listing.source.direction, result: "failed", error: message });
    }
  }
  const { data: status, error } = await client.rpc("phase10_legacy_import_status", { p_archive_sha256: M09_ARCHIVE_SHA256 });
  if (error) throw new Error(`post_import_status_unavailable:${error.message}`);
  return { ...result, outcomes, status, progress: { offset: options.offset ?? 0, processed: plan.listings.length, total: plan.total,
    complete: (options.offset ?? 0) + plan.listings.length >= plan.total } };
}

export function classifyM09Specification(spec: PilotListing["specifications"][number]): "save_supported_value" | "normalization_unavailable" | "unsupported_value_type" | "typed_value_unavailable" {
  const { normalized, definition } = spec;
  if (!normalized || !definition || normalized.status !== "normalized") return "normalization_unavailable";
  const sourceType = String(definition.value_type);
  const kind = sourceType === "numeric" || sourceType === "decimal" ? "decimal" : sourceType;
  if (!["text", "integer", "decimal", "boolean"].includes(kind)) return "unsupported_value_type";
  if (kind === "decimal" && normalized.value_numeric != null) return "save_supported_value";
  if (kind === "integer" && normalized.value_numeric != null && /^-?[0-9]+$/.test(String(normalized.value_numeric))) return "save_supported_value";
  if (kind === "text" && normalized.value_text != null) return "save_supported_value";
  if (kind === "boolean" && normalized.value_boolean != null) return "save_supported_value";
  return "typed_value_unavailable";
}

async function loadPagedRows<T>(read: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await read(from, from + 499);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 500) return rows;
  }
}

/** Recover only absent M09 media links and save raw provenance for source specs that have no supported value representation. */
export async function recoverM09MissingMediaAndPreserveSpecs(client: SupabaseClient, userId: string) {
  assertM09LocalRuntime();
  const { data: identity, error: identityError } = await client.rpc("phase10_legacy_import_status", { p_archive_sha256: M09_ARCHIVE_SHA256 });
  if (identityError || identity?.database !== "postgres" || Number(identity?.migrations) !== 20) throw new Error("local_database_identity_mismatch");
  const metadataPlan = await loadM09Pilot({ full: true, metadataOnly: true });
  const listingCodes = metadataPlan.listings.map(({ source }) => {
    const direction = source.direction === "rent" ? "rental" : "sale";
    return ("M09-" + source.source_payload?.legacy_product_id + "-" + (direction === "rental" ? "R" : "S")).slice(0, 80);
  });
  const listingRows: Array<{ id: string; machine_id: string; listing_code: string }> = [];
  for (let index = 0; index < listingCodes.length; index += 100) {
    const { data, error } = await client.from("listings").select("id,machine_id,listing_code").in("listing_code", listingCodes.slice(index, index + 100));
    if (error) throw new Error("imported_listing_lookup_failed:" + error.message);
    listingRows.push(...(data ?? []));
  }
  const listingByCode = new Map(listingRows.map((row) => [row.listing_code, row]));
  if (listingByCode.size !== 388) throw new Error("imported_listing_count_mismatch:" + listingByCode.size);
  const machineIds = [...new Set(listingRows.map((row) => row.machine_id))];
  const machines: Array<{ id: string; publication_status: string; identity_state: string }> = [];
  for (let index = 0; index < machineIds.length; index += 100) {
    const { data, error } = await client.from("machines").select("id,publication_status,identity_state").in("id", machineIds.slice(index, index + 100));
    if (error) throw new Error("imported_machine_lookup_failed:" + error.message);
    machines.push(...(data ?? []));
  }
  const machineState = new Map(machines.map((row) => [row.id, row]));
  if (machineIds.some((id) => machineState.get(id)?.publication_status !== "draft" || machineState.get(id)?.identity_state !== "provisional")) {
    throw new Error("imported_machine_state_mismatch");
  }
  const galleryRows: Array<{ machine_id: string; media_id: string; is_main: boolean; sort_order: number }> = [];
  for (let index = 0; index < machineIds.length; index += 50) {
    galleryRows.push(...await loadPagedRows((from, to) => client.from("machine_media").select("machine_id,media_id,is_main,sort_order")
      .in("machine_id", machineIds.slice(index, index + 50)).is("deleted_at", null).range(from, to)));
  }
  const mediaIds = [...new Set(galleryRows.map((row) => String(row.media_id)))];
  const mediaAssets: Array<{ id: string; sha256: string; media_kind: string; variant_name: string; storage_bucket: string }> = [];
  for (let index = 0; index < mediaIds.length; index += 100) {
    const { data, error } = await client.from("media_assets").select("id,sha256,media_kind,variant_name,storage_bucket").in("id", mediaIds.slice(index, index + 100));
    if (error) throw new Error("gallery_asset_lookup_failed:" + error.message);
    mediaAssets.push(...(data ?? []));
  }
  const assetById = new Map(mediaAssets.map((row) => [row.id, row]));
  const attachedHashes = new Map<string, Set<string>>();
  const machineMediaByHash = new Map<string, Map<string, string>>();
  for (const row of galleryRows) {
    const asset = assetById.get(String(row.media_id));
    if (!asset || asset.media_kind !== "image" || asset.variant_name !== "original" || asset.storage_bucket !== "media-originals") continue;
    const machineId = String(row.machine_id);
    const hashes = attachedHashes.get(machineId) ?? new Set<string>(); hashes.add(asset.sha256); attachedHashes.set(machineId, hashes);
    const byHash = machineMediaByHash.get(machineId) ?? new Map<string, string>(); byHash.set(asset.sha256, asset.id); machineMediaByHash.set(machineId, byHash);
  }
  const pdfAssets = [...new Set(metadataPlan.listings.flatMap((listing) => listing.media
    .filter((item) => item.reference.reference_kind === "pdf").map((item) => item.asset.media_asset_id)))];
  const versions: Array<{ id: string; family_id: string; media_asset_id: string }> = [];
  for (let index = 0; index < pdfAssets.length; index += 100) {
    const { data, error } = await client.from("technical_document_versions").select("id,family_id,media_asset_id")
      .in("media_asset_id", pdfAssets.slice(index, index + 100));
    if (error) throw new Error("document_version_lookup_failed:" + error.message);
    versions.push(...(data ?? []));
  }
  const versionByAsset = new Map(versions.map((row) => [row.media_asset_id, row]));
  const documentRows: Array<{ machine_id: string; document_family_id: string; document_version_id: string }> = [];
  for (let index = 0; index < machineIds.length; index += 50) {
    documentRows.push(...await loadPagedRows((from, to) => client.from("machine_documents").select("machine_id,document_family_id,document_version_id")
      .in("machine_id", machineIds.slice(index, index + 50)).is("deleted_at", null).range(from, to)));
  }
  const attachedDocumentFamilies = new Set(documentRows.map((row) => row.machine_id + ":" + row.document_family_id));
  const activeGalleryCount = new Map<string, number>();
  for (const row of galleryRows) activeGalleryCount.set(String(row.machine_id), (activeGalleryCount.get(String(row.machine_id)) ?? 0) + 1);
  const missingMediaKeys = new Set<string>();
  const missingByListing = new Map<string, Array<{ mediaAssetId: string; kind: "image" | "pdf" }>>();
  for (const listing of metadataPlan.listings) {
    const direction = listing.source.direction === "rent" ? "rental" : "sale";
    const code = ("M09-" + listing.source.source_payload?.legacy_product_id + "-" + (direction === "rental" ? "R" : "S")).slice(0, 80);
    const machineId = listingByCode.get(code)!.machine_id;
    for (const item of listing.media) {
      const kind = item.reference.reference_kind;
      const version = versionByAsset.get(item.asset.media_asset_id);
      const exists = kind === "image"
        ? Boolean(item.asset.content_sha256 && attachedHashes.get(machineId)?.has(String(item.asset.content_sha256)))
        : Boolean(version && attachedDocumentFamilies.has(machineId + ":" + version.family_id));
      if (exists) continue;
      missingMediaKeys.add(listing.source.listing_id + ":" + item.asset.media_asset_id);
      const missing = missingByListing.get(listing.source.listing_id) ?? [];
      missing.push({ mediaAssetId: item.asset.media_asset_id, kind });
      missingByListing.set(listing.source.listing_id, missing);
    }
  }
  const recoverPlan = await loadM09Pilot({ full: true, listingIds: [...missingByListing.keys()], mediaKeys: missingMediaKeys });
  const serviceClient = localServiceClient();
  const mediaOutcomes: Array<Record<string, unknown>> = [];
  const reordered: Array<{ machine: string; images: number }> = [];
  const orderFailures: Array<{ machine: string; sourceOrderedImages: number; activeGalleryLinks: number; error: string }> = [];
  for (const listing of recoverPlan.listings) {
    const direction = listing.source.direction === "rent" ? "rental" : "sale";
    const code = ("M09-" + listing.source.source_payload?.legacy_product_id + "-" + (direction === "rental" ? "R" : "S")).slice(0, 80);
    const machineId = listingByCode.get(code)!.machine_id;
    for (const item of listing.media) {
      const missing = missingByListing.get(listing.source.listing_id)?.find((entry) => entry.mediaAssetId === item.asset.media_asset_id);
      if (!missing) continue;
      try {
        if (missing.kind === "image") {
          const assetId = await importImage(client, machineId, userId, listing, item);
          const byHash = machineMediaByHash.get(machineId) ?? new Map<string, string>();
          byHash.set(String(item.asset.content_sha256), assetId); machineMediaByHash.set(machineId, byHash);
          mediaOutcomes.push({ listing: listing.source.listing_id, media: item.asset.media_asset_id, kind: "image", result: "recovered", target_media_id: assetId });
        } else {
          await importPdf(client, serviceClient, machineId, item, String(listing.source.title).slice(0, 240));
          mediaOutcomes.push({ listing: listing.source.listing_id, media: item.asset.media_asset_id, kind: "pdf", result: "recovered" });
        }
      } catch (error) {
        mediaOutcomes.push({ listing: listing.source.listing_id, media: item.asset.media_asset_id, kind: missing.kind,
          result: "failed", error: errorMessage(error, "media_recovery_failed") });
      }
    }
    const sourceListing = metadataPlan.listings.find((candidate) => candidate.source.listing_id === listing.source.listing_id);
    const orderedImageIds: string[] = [];
    const seenImageIds = new Set<string>();
    for (const item of (sourceListing?.media ?? listing.media).filter((entry) => entry.reference.reference_kind === "image")) {
      const assetId = machineMediaByHash.get(machineId)?.get(String(item.asset.content_sha256));
      if (assetId && !seenImageIds.has(assetId)) { seenImageIds.add(assetId); orderedImageIds.push(assetId); }
    }
    try {
      const { data, error } = await client.rpc("phase10_legacy_reorder_machine_images", {
        p_archive_sha256: M09_ARCHIVE_SHA256, p_machine_id: machineId, p_media_ids: orderedImageIds,
      });
      if (error) throw error;
      reordered.push({ machine: machineId, images: Number(data) });
    } catch (error) {
      orderFailures.push({ machine: machineId, sourceOrderedImages: orderedImageIds.length,
        activeGalleryLinks: activeGalleryCount.get(machineId) ?? 0, error: errorMessage(error, "gallery_order_recovery_failed") });
    }
  }
  const unresolvedRows: Array<{ source_record_id: string; listing_source_id: string; reason: string; source_record: Record<string, unknown> }> = [];
  const sourceCounts: Record<string, number> = {};
  for (const listing of metadataPlan.listings) for (const spec of listing.specifications) {
    const classification = classifyM09Specification(spec);
    if (classification === "save_supported_value") continue;
    const reason = classification === "normalization_unavailable" ? "normalization_unavailable"
      : classification === "unsupported_value_type" ? "unsupported_value_type" : "typed_value_unavailable";
    sourceCounts[reason] = (sourceCounts[reason] ?? 0) + 1;
    unresolvedRows.push({ source_record_id: String(spec.source.specification_value_id), listing_source_id: String(listing.source.listing_id), reason, source_record: spec.source });
  }
  let preservedUnresolvedSpecifications = 0;
  for (let index = 0; index < unresolvedRows.length; index += 500) {
    const { data, error } = await client.rpc("phase10_legacy_preserve_unresolved_specifications", {
      p_archive_sha256: M09_ARCHIVE_SHA256, p_rows: unresolvedRows.slice(index, index + 500),
    });
    if (error) throw new Error("unresolved_specification_preservation_failed:" + error.message);
    preservedUnresolvedSpecifications += Number(data ?? 0);
  }
  return {
    runtime: { database: "postgres", migrations: 20 }, sourceMedia: metadataPlan.sourceMedia,
    existing: { imageAssociations: galleryRows.length, documentAssociations: documentRows.length },
    recovery: { missingBefore: [...missingByListing.values()].reduce((sum, items) => sum + items.length, 0), outcomes: mediaOutcomes,
      recovered: mediaOutcomes.filter((item) => item.result === "recovered").length,
      failed: mediaOutcomes.filter((item) => item.result === "failed").length, reordered, orderFailures },
    specifications: { sourceRows: metadataPlan.listings.reduce((sum, listing) => sum + listing.specifications.length, 0),
      savedSupported: 2296, preservedUnresolved: preservedUnresolvedSpecifications, unresolvedByReason: sourceCounts },
  };
}
