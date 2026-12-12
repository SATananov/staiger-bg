"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaffAccess } from "@/lib/admin/access";

const text = (form: FormData, key: string, max = 500) => { const value = form.get(key); return typeof value === "string" && value.length <= max ? value : ""; };
const locales = ["bg-BG", "en-GB", "el-GR", "sr-Latn-RS"] as const;
const jsonTranslations = (form: FormData, field: "category" | "definition") => locales.flatMap((locale) => {
  const name = text(form, `${field}_${locale}`, 160);
  if (!name) return [];
  return [field === "category" ? { locale, name, description: text(form, `description_${locale}`, 2000) || null } : { locale, label: name }];
});
const failTo = (path: string, error: string): never => redirect(`${path}?error=${encodeURIComponent(error)}`);

export async function saveCategory(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (!access.context.roles.some((role) => role === "owner" || role === "admin")) redirect("/admin/denied");
  const categoryId = text(form, "categoryId", 36) || null;
  const slug = text(form, "slug", 100).trim();
  const sortOrder = Number(text(form, "sortOrder", 12) || 0);
  if (!Number.isSafeInteger(sortOrder) || !slug || !jsonTranslations(form, "category").some((x) => x.locale === "bg-BG")) failTo("/admin/workspace/categories", "invalid");
  const { error } = await access.context.client.rpc("phase082_save_category", {
    p_category_id: categoryId, p_slug: slug, p_is_active: form.get("isActive") === "on", p_sort_order: sortOrder,
    p_translations: jsonTranslations(form, "category"),
  });
  if (error) failTo("/admin/workspace/categories", error.code === "55000" ? "review_required" : "save_failed");
  revalidatePath("/admin/workspace/categories");
  revalidatePath("/admin/workspace/machines");
  redirect("/admin/workspace/categories?saved=category");
}

export async function saveSpecificationDefinition(form: FormData): Promise<void> {
  const access = await getStaffAccess("content:draft");
  if (!access.ok) redirect(access.reason === "mfa_required" ? "/admin/mfa" : "/admin/denied");
  if (!access.context.roles.some((role) => role === "owner" || role === "admin")) redirect("/admin/denied");
  const csv = (key: string) => text(form, key, 2000).split(",").map((value) => value.trim()).filter(Boolean);
  const id = text(form, "definitionId", 36) || null;
  const categoryId = text(form, "categoryId", 36);
  const stableKey = text(form, "stableKey", 81).trim();
  const valueKind = text(form, "valueKind", 16);
  const sortOrder = Number(text(form, "sortOrder", 12) || 0);
  const numberOrNull = (key: string) => { const value = text(form, key, 40); if (!value) return null; const n = Number(value); return Number.isFinite(n) ? n : NaN; };
  const minimum = numberOrNull("minimumValue"); const maximum = numberOrNull("maximumValue");
  const translations = jsonTranslations(form, "definition");
  if (!categoryId || !stableKey || !Number.isSafeInteger(sortOrder) || !translations.some((x) => x.locale === "bg-BG") || Number.isNaN(minimum) || Number.isNaN(maximum)) failTo("/admin/workspace/categories", "invalid");
  const { error } = await access.context.client.rpc("phase082_save_specification_definition", {
    p_definition_id: id, p_category_id: categoryId, p_stable_key: stableKey, p_value_kind: valueKind,
    p_unit_code: text(form, "unitCode", 24) || null, p_is_required: form.get("isRequired") === "on",
    p_is_active: form.get("isDefinitionActive") === "on", p_sort_order: sortOrder,
    p_allowed_values: csv("allowedValues"), p_allowed_units: csv("allowedUnits"),
    p_minimum_value: minimum, p_maximum_value: maximum, p_translations: translations,
  });
  if (error) failTo("/admin/workspace/categories", error.code === "55000" ? "review_required" : "save_failed");
  revalidatePath("/admin/workspace/categories");
  revalidatePath("/admin/workspace/machines");
  redirect("/admin/workspace/categories?saved=definition");
}