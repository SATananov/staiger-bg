import { localizeCategory, rentalCategories, salesCategories } from "@/data/categories";
import { machines } from "@/data/machines";
import type { CatalogKind } from "@/types/equipment";
import type { Locale } from "@/config/locales";
export const getCategories = (kind: CatalogKind, locale: Locale = "bg") => (kind === "sales" ? salesCategories : rentalCategories).map((category) => localizeCategory(category, locale));
export const getCategory = (kind: CatalogKind, slug: string, locale: Locale = "bg") => getCategories(kind, locale).find((item) => item.slug === slug);
export const getMachines = (kind: CatalogKind, categoryId?: string) => machines.filter((item) => item.kind === kind && (categoryId === undefined || item.categoryId === categoryId));
export const getMachine = (kind: CatalogKind, id: string) => machines.find((item) => item.kind === kind && item.id === id);
