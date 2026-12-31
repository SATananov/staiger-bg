import type { Locale } from "../config/locales";
import type { MachineImage } from "../types/equipment";
export const catalogVisualCopy = {
  bg: { listings: "Към обявите", reset: "Изчисти филтрите" },
  en: { listings: "Go to listings", reset: "Clear filters" },
  el: { listings: "Προς τις αγγελίες", reset: "Εκκαθάριση φίλτρων" },
  sr: { listings: "Idi na oglase", reset: "Obriši filtere" },
} satisfies Record<Locale, { listings: string; reset: string }>;

export function catalogImages(images: readonly MachineImage[], demonstration = false): MachineImage[] {
  return demonstration ? [] : images.filter(image => Boolean(resolveCatalogCategoryImage(image, [], true)));
}

// Catalog roots use only published, non-demonstration media. The marketing
// homepage may still intentionally use its approved editorial illustrations.
export function resolveCatalogCategoryImage(primary: MachineImage | undefined, failed: readonly string[], catalogOnly = false): MachineImage | undefined {
  if (!primary?.src || failed.includes(primary.src)) return undefined;
  if (catalogOnly && (primary.demo || primary.src.startsWith("/images/demo/"))) return undefined;
  return primary;
}
