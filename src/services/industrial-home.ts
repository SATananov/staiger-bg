import type { CatalogKind, EquipmentCategory } from "../types/equipment";

const editorialCovers: Readonly<Record<string, string>> = {
  "mobile-cranes": "cranes-v2.webp",
  "truck-mounted-platforms": "truck-lifts-v2.webp",
  "self-propelled-boom-lifts": "boom-lifts-v2.webp",
  "scissor-lifts": "scissor-lifts-v2.webp",
  telehandlers: "telehandlers-v2.webp",
  excavators: "excavators-v2.webp",
  "heavy-transport": "heavy-transport-v2.webp",
};

export const homeEditorialCover = (slug: string): string | undefined =>
  Object.hasOwn(editorialCovers, slug) ? "/images/demo/categories/" + editorialCovers[slug] : undefined;

export const homeCategoryPriorities: Readonly<Record<CatalogKind, readonly string[]>> = {
  sales: ["mobile-cranes", "self-propelled-boom-lifts", "scissor-lifts", "excavators", "truck-mounted-platforms"],
  rentals: ["truck-mounted-platforms", "scissor-lifts", "telehandlers", "self-propelled-boom-lifts", "mobile-cranes"],
};

// Homepage only: choose existing categories, never invent a category or listing.
export function homeCategoryTeasers(categories: readonly EquipmentCategory[], kind: CatalogKind): EquipmentCategory[] {
  const available = categories.filter(category => category.kind === kind);
  const preferred = homeCategoryPriorities[kind].flatMap(slug => available.filter(category => category.slug === slug));
  return [...preferred, ...available.filter(category => !homeCategoryPriorities[kind].includes(category.slug))]
    .slice(0, 4)
    .map(category => {
      const src = homeEditorialCover(category.slug);
      return src ? {...category, gallery: [{src, alt: category.name, demo: true}]} : category;
    });
}

// Keep market imagery stable on the homepage. Unknown categories still get
// their approved, same-category cloud covers from the existing deferred loader.
export function homeCoverCandidates(candidates: Record<string, string[]>, categories: readonly EquipmentCategory[]): Record<string, string[]> {
  const editorial = new Set(categories.filter(category => homeEditorialCover(category.slug)).map(category => category.kind + ":" + category.id));
  return Object.fromEntries(Object.entries(candidates).filter(([key]) => !editorial.has(key)));
}

export const homeTaskSlugs = [
  "self-propelled-boom-lifts", "scissor-lifts", "mobile-cranes", "truck-mounted-platforms",
] as const;
export type HomeTask = typeof homeTaskSlugs[number];
export const homeServiceImage = (id: string): string =>
  "/images/demo/slides/" + (id === "transport" ? "transport.webp" : id === "mobile-service" ? "projects.webp" : "service.webp");
