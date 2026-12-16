import type { Locale } from "../config/locales";
import type { MachineSpecification } from "../types/equipment";

export const publicCatalogViews = ["cards", "list", "table"] as const;
export type PublicCatalogView = (typeof publicCatalogViews)[number];
export const publicCatalogViewKey = "staiger-public-catalog-view-v1";

export function parsePublicCatalogView(value: unknown): PublicCatalogView {
  return value === "list" || value === "table" ? value : "cards";
}

export const publicCatalogViewCopy = {
  bg: { view: "Изглед", cards: "Карти", list: "Редове", table: "Таблица", photo: "Снимка", category: "Категория", machine: "Машина", kind: "Предложение", specs: "Характеристики", details: "Детайли", open: "Разгледай", more: "Всички характеристики", missing: "При запитване" },
  en: { view: "View", cards: "Cards", list: "List", table: "Table", photo: "Photo", category: "Category", machine: "Machine", kind: "Offer type", specs: "Specifications", details: "Details", open: "View category", more: "All specifications", missing: "On request" },
  el: { view: "Προβολή", cards: "Κάρτες", list: "Λίστα", table: "Πίνακας", photo: "Φωτογραφία", category: "Κατηγορία", machine: "Μηχάνημα", kind: "Τύπος προσφοράς", specs: "Χαρακτηριστικά", details: "Λεπτομέρειες", open: "Δείτε την κατηγορία", more: "Όλα τα χαρακτηριστικά", missing: "Κατόπιν αιτήματος" },
  sr: { view: "Prikaz", cards: "Kartice", list: "Lista", table: "Tabela", photo: "Fotografija", category: "Kategorija", machine: "Mašina", kind: "Vrsta ponude", specs: "Specifikacije", details: "Detalji", open: "Pogledajte kategoriju", more: "Sve specifikacije", missing: "Na upit" },
} satisfies Record<Locale, Record<"view" | PublicCatalogView | "photo" | "category" | "machine" | "kind" | "specs" | "details" | "open" | "more" | "missing", string>>;

export function publicTableSpecifications(specifications: readonly MachineSpecification[]): MachineSpecification[] {
  return specifications.filter(spec => spec.value !== null && String(spec.value).trim() !== "");
}
