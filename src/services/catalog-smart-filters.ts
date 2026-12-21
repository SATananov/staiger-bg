import type { Locale } from "../config/locales";
import type { EquipmentCategory, Machine, MachineSpecification } from "../types/equipment";

export type CatalogQuery = Record<string, string | string[] | undefined>;
type FacetBase = { id: string; key: string; unit: string; label: string; count: number };
export type CatalogFacet = FacetBase & ({ kind: "number"; low: number | null; high: number | null } | { kind: "choice"; choices: string[] });
export type CatalogFacetIndex = Record<string, CatalogFacet[]>;
type CatalogMachine = Pick<Machine, "categoryId" | "kind" | "specifications">;
export type ActiveFacet = { facet: CatalogFacet; min?: number; max?: number; choice?: string; invalid: boolean };
const yesNo = { bg: ["Да","Не"], en: ["Yes","No"], el: ["Ναι","Όχι"], sr: ["Da","Ne"] } satisfies Record<Locale, string[]>;
const priority = /working_height|work_height|lifting_height|platform_height|load_capacity|lifting_capacity|payload|outreach|reach|height|capacity|4x4|drive|power|fuel|terrain/;
const maxFacets = 16;

export function catalogNumber(value: unknown): number | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const raw = String(value).trim();
  if (!/^-?\d+(?:[.,]\d+)?$/.test(raw) || raw.length > 32) return undefined;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) && Math.abs(n) <= 1e12 ? n : undefined;
}
const unitOf = (spec: MachineSpecification) => (spec.unit ?? "").trim();
function matchingSpecs(machine: CatalogMachine, facet: Pick<FacetBase, "key" | "unit">) {
  return machine.specifications.filter(spec => spec.key === facet.key && unitOf(spec) === facet.unit);
}

// Only use same-kind, same-category, already published/catalogue-projected data.
// Never merge different units or infer missing values.
export type CatalogFilterDefinition = {categoryId:string; key:string; label:string; unit:string};
// Units used for quantitative specifications. Unrecognized units require recorded values.
const numericUnit = /^(kg|t|ton|tonne|g|m|mm|cm|km|m2|m3|m²|m³|kw|w|hp|kva|v|a|ah|kwh|l|l\/min|bar|kn|rpm|km\/h|m\/s|h|min|s|%|°)$/i;
export function buildCatalogFacets(categories: readonly EquipmentCategory[], machines: readonly CatalogMachine[], locale: Locale, definitions: readonly CatalogFilterDefinition[] = []): CatalogFacetIndex {
  return Object.fromEntries(categories.map(category => {
    const groups = new Map<string, { base: FacetBase; values: (string | number)[] }>();
    for (const machine of machines) {
      if (machine.kind !== category.kind || machine.categoryId !== category.id) continue;
      const seen = new Set<string>();
      for (const spec of machine.specifications) {
        if (spec.value === null || !String(spec.value).trim() || !spec.key || !spec.label) continue;
        const unit = unitOf(spec), id = JSON.stringify([category.slug, spec.key, unit]);
        // Conflicting duplicate values for a machine are not reliable filters.
        if (seen.has(id)) continue;
        seen.add(id);
        const exact = matchingSpecs(machine, {key:spec.key,unit});
        if (exact.length !== 1) continue;
        const entry = groups.get(id) ?? { base: { id, key: spec.key, unit, label: spec.label, count: 0 }, values: [] };
        entry.base.count++;
        entry.values.push(spec.value);
        groups.set(id, entry);
      }
    }
    const facets: CatalogFacet[] = [];
    for (const { base, values } of groups.values()) {
      const numbers = values.map(catalogNumber);
      if (numbers.every((n): n is number => n !== undefined)) {
        facets.push({ ...base, kind: "number", low: Math.min(...numbers), high: Math.max(...numbers) });
      } else if (numbers.every(n => n === undefined) && !base.unit) {
        const choices = [...new Set(values.map(v=>String(v).trim()))].sort((a,b)=>a.localeCompare(b,locale));
        const booleans = choices.every(v => yesNo[locale].includes(v));
        if ((booleans || choices.length >= 2) && choices.length <= 8 && choices.every(v=>v.length<=48)) facets.push({ ...base, kind: "choice", choices });
      }
    }
    // Approved category definitions can offer a range input before any machine
    // has a value. Never invent bounds or combine different units.
    for (const definition of definitions) {
      if (definition.categoryId !== category.id || !numericUnit.test(definition.unit)) continue;
      const id=JSON.stringify([category.slug,definition.key,definition.unit]);
      if (!groups.has(id) && !facets.some(facet=>facet.id===id))
        facets.push({id,key:definition.key,label:definition.label,unit:definition.unit,count:0,kind:"number",low:null,high:null});
    }
    return [category.slug, facets.sort((a,b)=>Number(priority.test(b.key))-Number(priority.test(a.key)) || b.count-a.count || a.id.localeCompare(b.id)).slice(0,maxFacets)];
  }));
}
export function facetsFor(index: CatalogFacetIndex, slug: string): CatalogFacet[] {
  return Object.hasOwn(index, slug) ? index[slug] : [];
}
export function technicalParam(facet: CatalogFacet, part: "min" | "max" | "choice") { return "tech_" + part + "_" + facet.id; }
const read = (query: CatalogQuery, name: string) => Object.hasOwn(query,name) ? query[name] : undefined;
export function parseCatalogFilters(query: CatalogQuery, facets: readonly CatalogFacet[]): ActiveFacet[] {
  const active: ActiveFacet[] = [];
  for (const facet of facets) {
    if (facet.kind === "number") {
      const a = read(query,technicalParam(facet,"min")), b = read(query,technicalParam(facet,"max"));
      if ((a===undefined || a==="") && (b===undefined || b==="")) continue;
      const min = catalogNumber(a), max = catalogNumber(b);
      const invalid = (a!==undefined && a!=="" && min===undefined) || (b!==undefined && b!=="" && max===undefined) || (min!==undefined && max!==undefined && min>max);
      active.push({facet,min,max,invalid});
    } else {
      const v = read(query,technicalParam(facet,"choice"));
      if (v===undefined || v==="") continue;
      const choice = typeof v==="string" && facet.choices.includes(v) ? v : undefined;
      active.push({facet,choice,invalid:choice===undefined});
    }
  }
  return active;
}
export function matchesCatalogFilters(machine: CatalogMachine, active: readonly ActiveFacet[]): boolean {
  return active.every(({facet,min,max,choice,invalid}) => {
    if (invalid) return false;
    const specs = matchingSpecs(machine,facet);
    if (specs.length!==1 || specs[0].value===null) return false;
    if (facet.kind==="choice") return choice!==undefined && String(specs[0].value).trim()===choice;
    const n = catalogNumber(specs[0].value);
    return n!==undefined && (min===undefined||n>=min) && (max===undefined||n<=max);
  });
}
export function appendCatalogFilters(params: URLSearchParams, active: readonly ActiveFacet[]) {
  // Preserve only validated filters on pagination. Invalid filters have no results.
  for (const {facet,min,max,choice,invalid} of active) {
    if (invalid) continue;
    if (min!==undefined) params.set(technicalParam(facet,"min"),String(min));
    if (max!==undefined) params.set(technicalParam(facet,"max"),String(max));
    if (choice!==undefined) params.set(technicalParam(facet,"choice"),choice);
  }
  return params;
}
const liftingFirst = ["mobile-cranes","truck-mounted-platforms","self-propelled-boom-lifts","self-propelled-platforms","scissor-lifts","telehandlers","tracked-platforms","trailer-mounted-platforms","forklifts","forklifts-and-other","heavy-transport","excavators"];
export function orderCatalogCategories(categories: readonly EquipmentCategory[]): EquipmentCategory[] {
  const rank = (slug: string) => {const i=liftingFirst.indexOf(slug);return i<0?liftingFirst.length:i;};
  return [...categories].sort((a,b)=>rank(a.slug)-rank(b.slug));
}
export function catalogCategoryCounts(categories: readonly EquipmentCategory[], machines: readonly CatalogMachine[]): Record<string,number> {
  return Object.fromEntries(categories.map(c=>[c.slug,machines.filter(m=>m.kind===c.kind&&m.categoryId===c.id).length]));
}
