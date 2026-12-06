import { rentalCategories, salesCategories } from "@/data/categories";
import { machines } from "@/data/machines";
import type { CatalogKind } from "@/types/equipment";
export const getCategories = (kind: CatalogKind) => kind === "sales" ? salesCategories : rentalCategories;
export const getCategory = (kind: CatalogKind, slug: string) => getCategories(kind).find((item) => item.slug === slug);
export const getMachines = (kind: CatalogKind, categoryId?: string) => machines.filter((item) => item.kind === kind && (categoryId === undefined || item.categoryId === categoryId));
export const getMachine = (kind: CatalogKind, id: string) => machines.find((item) => item.kind === kind && item.id === id);
