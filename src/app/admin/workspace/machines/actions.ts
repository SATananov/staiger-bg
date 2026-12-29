"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaffAccess } from "@/lib/admin/access";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clean = (value: FormDataEntryValue | null, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

export async function saveMachineDossier(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId = clean(form.get("machineId"), 36) || null;
  const expectedVersion = Number(form.get("rowVersion") ?? 0);
  const categoryId = clean(form.get("categoryId"), 36);
  const manufacturerId = clean(form.get("manufacturerId"), 36) || null;
  if ((machineId && !uuid.test(machineId)) || (manufacturerId && !uuid.test(manufacturerId)) || !uuid.test(categoryId) || !Number.isSafeInteger(expectedVersion)) {
    redirect("/admin/workspace/machines?error=invalid");
  }
  const canManageCommercial = access.context.roles.some((role) => role === "owner" || role === "admin");
  const offerings = (["rental", "sale"] as const).flatMap((kind) => form.get(`${kind}Enabled`) === "on" ? (() => {
    const commercialAction = canManageCommercial ? clean(form.get(`${kind}CommercialAction`), 16) || "unchanged" : "unchanged";
    if (!["unchanged", "update"].includes(commercialAction)) redirect(`/admin/workspace/machines/${machineId}?error=invalid`);
    return [{
      kind,
      listing_code: clean(form.get(`${kind}Code`), 80) || `${clean(form.get("catalogNumber"), 70)}-${kind === "rental" ? "R" : "S"}`,
      title: clean(form.get(`${kind}Title`), 240) || clean(form.get("title"), 240) || clean(form.get("catalogNumber"), 80),
      description: clean(form.get(`${kind}Description`), 5000),
      commercial_action: commercialAction,
      ...(commercialAction === "update" ? {
        amount: clean(form.get(`${kind}Amount`), 32),
        currency: clean(form.get(`${kind}Currency`), 3),
        price_mode: clean(form.get(`${kind}PriceMode`), 24),
        price_unit: clean(form.get(`${kind}PriceUnit`), 80),
        vat_included: clean(form.get(`${kind}VatIncluded`), 8),
        availability_status: clean(form.get(`${kind}Availability`), 24),
      } : {}),
    }];
  })() : []);
  const serialMode = access.context.roles.includes("owner") ? clean(form.get("serialAction"), 16) : "unchanged";
  if (!["unchanged", "replace", "clear"].includes(serialMode)) redirect("/admin/workspace/machines?error=invalid");
  const dossier = {
    catalog_number: clean(form.get("catalogNumber"), 80),
    category_id: categoryId,
    manufacturer_id: manufacturerId,
    model: clean(form.get("model"), 160),
    condition: clean(form.get("condition"), 32) || "unknown",
    title: clean(form.get("title"), 240),
    description: clean(form.get("description"), 5000),
    // Failed or omitted reads are safe: only explicit replace/clear actions
    // modify the private value. Replacement strings remain byte-for-byte.
    serial_action: serialMode === "replace" ? "set" : serialMode === "clear" ? "clear" : "unchanged",
    ...(serialMode === "replace" ? { serial_number: form.get("serialNumber") as string ?? "" } : {}),
    offerings,
  };
  const { data, error } = await access.context.client.rpc("phase081_save_machine_dossier", {
    p_machine_id: machineId,
    p_expected_version: machineId ? expectedVersion : null,
    p_dossier: dossier,
  });
  if (error || !data?.[0]?.machine_id) {
    const reason = error?.code === "40001" ? "conflict" : error?.code === "55000" ? "revision_required" : error?.message?.includes("category change blocked") ? "category_specs" : "save_failed";
    redirect(machineId ? `/admin/workspace/machines/${machineId}?error=${reason}` : `/admin/workspace/machines?error=${reason}`);
  }
  revalidatePath("/admin/workspace/machines");
  const photoBatch=clean(form.get("photoBatch"),36);
  if(!machineId&&uuid.test(photoBatch)) redirect(`/admin/workspace/photo-intake/review/${photoBatch}?machine=${data[0].machine_id}`);
  if (!machineId && form.get("afterSave") === "gallery") redirect(`/admin/workspace/machines/${data[0].machine_id}?saved=1&tab=gallery`);
  redirect(`/admin/workspace/machines/${data[0].machine_id}?saved=1`);
}

export async function saveMachineSpecifications(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId = clean(form.get("machineId"), 36); const expectedVersion = Number(form.get("rowVersion"));
  const ids = form.getAll("definitionId").filter((value): value is string => typeof value === "string");
  if (!uuid.test(machineId) || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1 || ids.length > 200 || ids.some((id) => !uuid.test(id))) redirect(`/admin/workspace/machines/${machineId}?error=invalid_specs`);
  const values = ids.map((id) => {
    const prefix = `spec_${id}`; const get = (key: string) => form.get(`${prefix}_${key}`);
    const optional = (key: string) => { const v = get(key); return typeof v === "string" && v !== "" ? v : null; };
    const dimensions = Object.fromEntries((["length", "width", "height", "depth"] as const).flatMap((key) => {
      const value = optional(key); const unitValue = get(`${key}_unit`);
      const unit = typeof unitValue === "string" ? unitValue : "";
      if (value === null && !unit) return [];
      if (value === null || !unit) redirect(`/admin/workspace/machines/${machineId}?error=incomplete_dimension`);
      return [[key, { value, unit }]];
    }));
    const raw = {
      definition_id: id,
      text_value: optional("text"), integer_value: optional("integer"), decimal_value: optional("decimal"),
      boolean_value: optional("boolean"), enum_value: optional("enum"), value_unit: optional("unit"),
      ...(Object.keys(dimensions).length ? { dimensions_value: dimensions } : {}),
    };
    return raw;
  });
  const { error } = await access.context.client.rpc("phase082_save_machine_specifications", {
    p_machine_id: machineId, p_expected_version: expectedVersion, p_values: values,
  });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${error.code === "40001" ? "conflict" : error.code === "55000" ? "revision_required" : error.code === "23514" ? "invalid_specs" : "spec_save_failed"}`);
  revalidatePath(`/admin/workspace/machines/${machineId}`);
  redirect(`/admin/workspace/machines/${machineId}?saved_specs=1`);
}
export async function archiveMachineDossier(form: FormData): Promise<void> {
  await transitionMachine(form, "phase081_archive_machine");
}

export async function restoreMachineDossier(form: FormData): Promise<void> {
  await transitionMachine(form, "phase081_restore_machine");
}

export async function attachMachineMedia(form: FormData): Promise<void> {
  const access = await getStaffAccess("media:manage");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId = clean(form.get("machineId"), 36);
  const mediaId = clean(form.get("mediaId"), 36);
  const kind = clean(form.get("kind"), 24);
  const listingId = clean(form.get("listingId"), 36);
  const rowVersion = Number(form.get("rowVersion"));
  if (!uuid.test(machineId) || !uuid.test(mediaId) || !Number.isSafeInteger(rowVersion) || rowVersion < 1 || !["machine", "document", "private_document"].includes(kind) || (kind !== "machine" && !uuid.test(listingId))) {
    redirect(`/admin/workspace/machines/${machineId}?error=invalid_media`);
  }
  const { error } = await access.context.client.rpc("phase081_attach_media", {
    p_entity_kind: kind,
    p_entity_id: kind === "machine" ? machineId : listingId,
    p_media_id: mediaId,
    p_expected_version: rowVersion,
  });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${error.code === "40001" ? "conflict" : "media_attach_failed"}`);
  revalidatePath(`/admin/workspace/machines/${machineId}`);
  redirect(`/admin/workspace/machines/${machineId}?saved_media=1`);
}

const galleryLocales = ["bg-BG", "en-GB", "el-GR", "sr-Latn-RS"] as const;
async function galleryAccess(form: FormData) {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId = clean(form.get("machineId"), 36);
  const expectedVersion = Number(form.get("rowVersion"));
  if (!uuid.test(machineId) || !Number.isSafeInteger(expectedVersion) || expectedVersion < 1) redirect("/admin/workspace/machines?error=invalid_media");
  return { access, machineId, expectedVersion };
}
function galleryFailure(code?: string) {
  return code === "40001" ? "conflict" : code === "55000" ? "revision_required" : code === "P0831" ? "foreign_main" : code === "P0832" ? "stale_recovery" : code === "54000" ? "gallery_limit" : code === "42501" ? "media_denied" : "media_operation_failed";
}
function gallerySuccess(machineId: string, value: string) {
  revalidatePath(`/admin/workspace/machines/${machineId}`);
  redirect(`/admin/workspace/machines/${machineId}?saved_media=${encodeURIComponent(value)}`);
}

export async function attachExistingMachineImage(form: FormData): Promise<void> {
  const { access, machineId, expectedVersion } = await galleryAccess(form);
  const mediaId = clean(form.get("mediaId"), 36);
  if (!uuid.test(mediaId)) redirect(`/admin/workspace/machines/${machineId}?error=invalid_media`);
  const { error } = await access.context.client.rpc("phase083_attach_machine_image", { p_machine_id: machineId, p_media_id: mediaId, p_expected_version: expectedVersion });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${galleryFailure(error.code)}`);
  gallerySuccess(machineId, "added");
}

export async function removeMachineImageAssociation(form: FormData): Promise<void> {
  const { access, machineId, expectedVersion } = await galleryAccess(form);
  const mediaId = clean(form.get("mediaId"), 36);
  if (!uuid.test(mediaId)) redirect(`/admin/workspace/machines/${machineId}?error=invalid_media`);
  const { error } = await access.context.client.rpc("phase083_remove_machine_image", { p_machine_id: machineId, p_media_id: mediaId, p_expected_version: expectedVersion });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${galleryFailure(error.code)}`);
  gallerySuccess(machineId, "removed");
}

export async function setMachineMainImage(form: FormData): Promise<void> {
  const { access, machineId, expectedVersion } = await galleryAccess(form);
  const mediaId = clean(form.get("mediaId"), 36);
  if (!uuid.test(mediaId)) redirect(`/admin/workspace/machines/${machineId}?error=invalid_media`);
  const { error } = await access.context.client.rpc("phase083_set_machine_main_image", { p_machine_id: machineId, p_media_id: mediaId, p_expected_version: expectedVersion });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${galleryFailure(error.code)}`);
  gallerySuccess(machineId, "main");
}

export async function moveMachineGalleryImage(form: FormData): Promise<void> {
  const { access, machineId, expectedVersion } = await galleryAccess(form);
  const ids = form.getAll("galleryOrderId").filter((value): value is string => typeof value === "string");
  const mediaId = clean(form.get("mediaId"), 36);
  const direction = clean(form.get("direction"), 4);
  if (ids.length > 200 || ids.some((id) => !uuid.test(id)) || !uuid.test(mediaId) || !["up", "down"].includes(direction)) redirect(`/admin/workspace/machines/${machineId}?error=invalid_media`);
  const index = ids.indexOf(mediaId);
  const target = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= ids.length) redirect(`/admin/workspace/machines/${machineId}?error=invalid_media`);
  [ids[index], ids[target]] = [ids[target]!, ids[index]!];
  const { error } = await access.context.client.rpc("phase083_reorder_machine_gallery", { p_machine_id: machineId, p_media_ids: ids, p_expected_version: expectedVersion });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${galleryFailure(error.code)}`);
  gallerySuccess(machineId, "reordered");
}

export async function retireUnassociatedMachineImage(form: FormData): Promise<void> {
  const machineId = clean(form.get("machineId"), 36);
  const mediaId = clean(form.get("mediaId"), 36);
  const access = await getStaffAccess("media:manage");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (!access.context.roles.some((role) => role === "owner" || role === "admin") || !uuid.test(machineId) || !uuid.test(mediaId)) redirect("/admin/denied");
  const { error } = await access.context.client.rpc("phase083_retire_unassociated_machine_image", { p_asset_id: mediaId });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${galleryFailure(error.code)}`);
  gallerySuccess(machineId, "retired");
}

export async function classifyStaleMachineImageRecovery(form: FormData): Promise<void> {
  const machineId = clean(form.get("machineId"), 36);
  const mediaId = clean(form.get("mediaId"), 36);
  const access = await getStaffAccess("media:manage");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (!access.context.roles.some((role) => role === "owner" || role === "admin") || !uuid.test(machineId) || !uuid.test(mediaId)) redirect("/admin/denied");
  const { error } = await access.context.client.rpc("phase083_classify_stale_machine_image_recovery", { p_asset_id: mediaId });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${galleryFailure(error.code)}`);
  gallerySuccess(machineId, "classified");
}
export async function saveMachineImageText(form: FormData): Promise<void> {
  const { access, machineId, expectedVersion } = await galleryAccess(form);
  const mediaId = clean(form.get("mediaId"), 36);
  if (!uuid.test(mediaId)) redirect(`/admin/workspace/machines/${machineId}?error=invalid_media`);
  const altText = Object.fromEntries(galleryLocales.map((locale) => [locale, clean(form.get(`alt_${locale}`), 500)]));
  const caption = Object.fromEntries(galleryLocales.map((locale) => [locale, clean(form.get(`caption_${locale}`), 2000)]));
  const { error } = await access.context.client.rpc("phase083_update_machine_image_text", { p_machine_id: machineId, p_media_id: mediaId, p_expected_version: expectedVersion, p_alt_text: altText, p_caption: caption });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${galleryFailure(error.code)}`);
  gallerySuccess(machineId, "details");
}

async function transitionMachine(form: FormData, operation: "phase081_archive_machine" | "phase081_restore_machine"): Promise<void> {
  const access = await getStaffAccess("content:publish");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (!access.context.roles.includes("owner")) redirect("/admin/denied");
  const machineId = clean(form.get("machineId"), 36);
  const rowVersion = Number(form.get("rowVersion"));
  if (!uuid.test(machineId) || !Number.isSafeInteger(rowVersion) || rowVersion < 1) redirect("/admin/workspace/machines?error=invalid");
  const { error } = await access.context.client.rpc(operation, { p_machine_id: machineId, p_expected_version: rowVersion });
  if (error) redirect(`/admin/workspace/machines/${machineId}?error=${error.code === "40001" ? "conflict" : "transition_failed"}`);
  revalidatePath("/admin/workspace/machines");
  redirect(`/admin/workspace/machines/${machineId}?transition=${operation === "phase081_archive_machine" ? "archived" : "restored"}`);
}

export async function removeMachineSpecifications(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  const machineId = clean(form.get("machineId"), 36);
  const version = Number(form.get("rowVersion"));
  const definitionId = clean(form.get("definitionId"), 36);
  const all = form.get("scope") === "all";
  if (!uuid.test(machineId) || !Number.isSafeInteger(version) || version < 1 ||
      (!all && !uuid.test(definitionId)) || (all && definitionId)) redirect("/admin/workspace/machines");
  const { error } = await access.context.client.rpc("admin_remove_machine_specifications", {
    p_machine_id: machineId, p_expected_version: version, p_definition_id: all ? null : definitionId,
  });
  const base = `/admin/workspace/machines/${machineId}?tab=specifications`;
  if (error) redirect(base + "&error=" + (error.code === "40001" ? "conflict" : "spec_save_failed"));
  revalidatePath(`/admin/workspace/machines/${machineId}`);
  redirect(base + "&saved_specs=1");
}

