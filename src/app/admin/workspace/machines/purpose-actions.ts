"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaffAccess } from "@/lib/admin/access";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function saveMachinePurpose(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (!access.context.roles.some(role => role === "owner" || role === "admin")) redirect("/admin/denied");
  const id = String(form.get("machineId") ?? "");
  const version = Number(form.get("rowVersion"));
  if (!uuid.test(id) || !Number.isSafeInteger(version) || version < 1) redirect("/admin/workspace/machines?error=invalid");
  const { error } = await access.context.client.rpc("admin_set_machine_purposes", {
    p_machine_id: id,
    p_expected_version: version,
    p_rental: form.get("rental") === "on",
    p_sale: form.get("sale") === "on",
    p_confirm_archive: form.get("confirmArchive") === "on",
  });
  const path = "/admin/workspace/machines/" + id;
  if (error) {
    const reason = error.code === "40001" ? "conflict" : error.code === "42501" ? "rights"
      : error.code === "55000" ? "blocked" : error.code === "23505" ? "code" : "failed";
    redirect(path + "?purposeError=" + reason);
  }
  revalidatePath(path);
  revalidatePath("/admin/workspace/machines");
  revalidatePath("/admin/workspace/availability");
  redirect(path + "?purposeSaved=1");
}

export async function savePurposeDraft(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (!access.context.roles.some(role => role === "owner" || role === "admin")) redirect("/admin/denied");
  const machineId = String(form.get("machineId") ?? "");
  const listingId = String(form.get("listingId") ?? "");
  const version = Number(form.get("version"));
  const kind = form.get("kind") === "sale" ? "sale" : "rental";
  if (!uuid.test(machineId) || !uuid.test(listingId) || !Number.isSafeInteger(version) || version < 1)
    redirect("/admin/workspace/machines?error=invalid");
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const { error } = await access.context.client.rpc("admin_update_bound_machine_purpose_draft", {
    p_machine_id: machineId, p_kind: kind,
    p_listing_id: listingId, p_expected_version: version,
    p_data: { code: value("code"), title: value("title"), description: value("description"),
      amount: value("amount"), currency: value("currency"), price_mode: value("priceMode"),
      price_unit: value("priceUnit"), vat_included: value("vat") },
  });
  const path = "/admin/workspace/machines/" + machineId;
  if (error) redirect(path + "?tab=" + kind + "&draftError=" + (error.code === "40001" ? "conflict" : "invalid"));
  revalidatePath(path);
  redirect(path + "?tab=" + kind + "&draftSaved=1");
}
