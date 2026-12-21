import type { Locale } from "../../config/locales";
import type { CatalogKind, EquipmentCategory, Machine, MachineSpecification } from "../../types/equipment";

export const cloudLocales: Record<Locale, string> = { bg: "bg-BG", en: "en-GB", el: "el-GR", sr: "sr-Latn-RS" };
export const catalogTables = {
  categories: { columns: "id,parent_id,slug,sort_order,is_active,review_status,publication_status,deleted_at", filters: { review_status: "eq.approved", publication_status: "eq.published", deleted_at: "is.null", is_active: "eq.true" } },
  category_translations: { columns: "id,category_id,locale,name,description,review_status,publication_status", filters: { review_status: "eq.approved", publication_status: "eq.published" } },
  machines: { columns: "id,category_id,model,review_status,publication_status,deleted_at", filters: { review_status: "eq.approved", publication_status: "eq.published", deleted_at: "is.null" } },
  listings: { columns: "id,machine_id,kind,listing_code,review_status,publication_status,deleted_at", filters: { review_status: "eq.approved", publication_status: "eq.published", deleted_at: "is.null" } },
  machine_translations: { columns: "id,machine_id,locale,title,description,review_status,publication_status", filters: { review_status: "eq.approved", publication_status: "eq.published" } },
  listing_translations: { columns: "id,listing_id,locale,title,description,review_status,publication_status", filters: { review_status: "eq.approved", publication_status: "eq.published" } },
  specification_definitions: { columns: "id,category_id,stable_key,unit_code,sort_order,review_status,is_active", filters: { review_status: "eq.approved", is_active: "eq.true" } },
  specification_definition_translations: { columns: "id,definition_id,locale,label", filters: {} },
  machine_specifications: { columns: "id,machine_id,category_id,definition_id,text_value,integer_value,decimal_value,boolean_value,enum_value,value_unit,review_status", filters: { review_status: "eq.approved" } },
} as const;
export type CatalogTable = keyof typeof catalogTables;
export type Row = Record<string, unknown>;
export type CatalogRows = Record<CatalogTable, Row[]>;
export type CloudOffer = { code: string; machineId: string; machine: Machine };
export type CloudFilterDefinition = {categoryId:string; key:string; label:string; unit:string};
export type CloudCatalog = { categories: EquipmentCategory[]; offers: CloudOffer[]; filterDefinitions?:CloudFilterDefinition[] };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const id = (v: unknown): v is string => typeof v === "string" && uuid.test(v);
const text = (v: unknown, max = 4000): string | undefined => typeof v === "string" && v.trim() && v.length <= max ? v.trim() : undefined;
const approved = (r: Row) => r.review_status === "approved";
const published = (r: Row) => approved(r) && r.publication_status === "published";
const active = (r: Row) => published(r) && r.deleted_at === null;
function unique(rows: Row[], key: string): Map<string, Row> {
  const out = new Map<string, Row>();
  const ambiguous = new Set<string>();
  for (const r of rows) {
    const k = r[key];
    if (!id(k) || ambiguous.has(k)) continue;
    if (out.has(k)) { out.delete(k); ambiguous.add(k); }
    else out.set(k, r);
  }
  return out;
}
function sortNumber(v: unknown) { return typeof v === "number" && Number.isFinite(v) ? v : 0; }
function numeric(v: unknown): string | number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && /^-?\d+(?:\.\d+)?$/.test(v) && v.length <= 40) return v;
  return undefined;
}
const booleanLabels: Record<Locale, readonly [string, string]> = { bg: ["Не", "Да"], en: ["No", "Yes"], el: ["Όχι", "Ναι"], sr: ["Ne", "Da"] };
export function projectCloudCatalog(rows: CatalogRows, locale: Locale): CloudCatalog {
  const language = cloudLocales[locale];
  const localized = (r: Row) => r.locale === language && published(r);
  const cats = unique(rows.categories.filter(r => active(r) && r.is_active === true), "id");
  const catNames = unique(rows.category_translations.filter(localized), "category_id");
  const machines = unique(rows.machines.filter(active), "id");
  const machineTitles = unique(rows.machine_translations.filter(localized), "machine_id");
  const listingTitles = unique(rows.listing_translations.filter(localized), "listing_id");
  const definitions = unique(rows.specification_definitions.filter(r => approved(r) && r.is_active === true), "id");
  const labels = unique(rows.specification_definition_translations.filter(r => r.locale === language), "definition_id");
  const specsByMachine = new Map<string, { item: MachineSpecification; order: number }[]>();
  for (const r of rows.machine_specifications) {
    if (!approved(r) || !id(r.machine_id) || !id(r.definition_id)) continue;
    const m = machines.get(r.machine_id), d = definitions.get(r.definition_id), label = text(labels.get(r.definition_id)?.label, 240);
    if (!m || !d || !label || r.category_id !== m.category_id || d.category_id !== m.category_id) continue;
    const key = text(d.stable_key, 120);
    // Free text and enum values are not translated by this foundation. Never display them in another locale.
    const booleanValue = typeof r.boolean_value === "boolean" ? booleanLabels[locale][r.boolean_value ? 1 : 0] : undefined;
    const value = numeric(r.integer_value) ?? numeric(r.decimal_value) ?? booleanValue ?? (locale === "bg" ? text(r.text_value, 300) ?? text(r.enum_value, 300) : undefined);
    if (!key || value === undefined) continue;
    const group = specsByMachine.get(r.machine_id) ?? [];
    group.push({ item: { key, label, value, unit: typeof r.boolean_value === "boolean" ? null : text(r.value_unit, 30) ?? text(d.unit_code, 30) ?? null }, order: sortNumber(d.sort_order) });
    specsByMachine.set(r.machine_id, group);
  }
  const categories = new Map<string, EquipmentCategory>();
  const offers: CloudOffer[] = [];
  for (const [listingId, r] of unique(rows.listings.filter(active), "id")) {
    const kind: CatalogKind | undefined = r.kind === "sale" ? "sales" : r.kind === "rental" ? "rentals" : undefined;
    if (!kind || !id(r.machine_id)) continue;
    const m = machines.get(r.machine_id), lt = listingTitles.get(listingId), mt = machineTitles.get(r.machine_id);
    if (!m || !id(m.category_id)) continue;
    const c = cats.get(m.category_id), ct = catNames.get(m.category_id);
    const title = text(lt?.title, 240), name = text(ct?.name, 240), categorySlug = text(c?.slug, 120);
    // Require explicitly published translations in the requested language; no mixed-language fallback.
    if (!c || !title || !name || !categorySlug || !slug.test(categorySlug)) continue;
    const code = text(r.listing_code, 120) ?? "";
    const categoryKey = `${kind}:${m.category_id}`;
    categories.set(categoryKey, { id: m.category_id, slug: categorySlug, kind, name, description: text(ct?.description) ?? null, gallery: [] });
    const specifications = (specsByMachine.get(r.machine_id) ?? []).sort((a,b) => a.order - b.order || a.item.key.localeCompare(b.item.key)).map(s => s.item);
    offers.push({ code, machineId: r.machine_id, machine: { id: listingId, slug: listingId, kind, categoryId: m.category_id, title, description: text(lt?.description) ?? text(mt?.description) ?? null, model: text(m.model, 240) ?? null, specifications, images: [], documents: [], isDemonstration: false } });
  }
  const visibleCategoryIds = new Set([...categories.values()].map(category=>category.id));
  const filterDefinitions:CloudFilterDefinition[] = [];
  for (const [definitionId, definition] of definitions) {
    const categoryId=definition.category_id, key=text(definition.stable_key,120), unit=text(definition.unit_code,30), label=text(labels.get(definitionId)?.label,240);
    if (typeof categoryId==="string" && visibleCategoryIds.has(categoryId) && key && unit && label)
      filterDefinitions.push({categoryId,key,unit,label});
  }
  return { ...(filterDefinitions.length?{filterDefinitions}:{}), categories: [...categories.values()].sort((a,b) => sortNumber(cats.get(a.id)?.sort_order) - sortNumber(cats.get(b.id)?.sort_order) || a.slug.localeCompare(b.slug)), offers };
}
