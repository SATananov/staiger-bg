import type { Locale } from "../config/locales";
import type { CatalogKind, EquipmentCategory } from "../types/equipment";
import { navigation, hrefFor } from "../lib/routes.ts";
import { homeCategoryPriorities, homeEditorialCover } from "./industrial-home.ts";

export type NavigationCategory = Pick<EquipmentCategory, "id" | "slug" | "name">;
export type NavigationCategories = Record<CatalogKind, NavigationCategory[]>;

// Sales has priority in the header without changing the existing route model.
export const industrialNavigation = [navigation[0], navigation[2], navigation[1], ...navigation.slice(3)];

export function navigationCategories(categories: NavigationCategories | undefined, kind: CatalogKind, fallback: () => NavigationCategory[]): NavigationCategory[] {
  // An explicitly empty published cloud category list is authoritative.
  return categories === undefined ? fallback() : categories[kind];
}

export function navigationCategoryHref(locale: Locale, kind: CatalogKind, slug: string): string {
  return hrefFor(locale, `/${kind}/category/${slug}`);
}

export function navigationActive(pathname: string, locale: Locale, href: string): boolean {
  const target = hrefFor(locale, href);
  const path = pathname.replace(/\/+$/, "");
  return path === target || (href !== "" && path.startsWith(target + "/"));
}

export function navigationCategoryGroups(categories: readonly NavigationCategory[], kind: CatalogKind) {
  // Use existing editorial images only, with no gallery or listing data reads.
  const priorities = homeCategoryPriorities[kind];
  const ordered = [...priorities.flatMap(slug => categories.filter(category => category.slug === slug)),
    ...categories.filter(category => !priorities.includes(category.slug))];
  const featured = ordered.flatMap(category => {
    const image = homeEditorialCover(category.slug);
    return image ? [{category, image}] : [];
  }).slice(0, 4);
  const featuredIds = new Set(featured.map(entry => entry.category.id));
  const remaining = categories.filter(category => !featuredIds.has(category.id));
  return {featured, remaining};
}
