import "server-only";
import { cache } from "react";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import type { Locale } from "@/config/locales";
import { createAnonymousCatalogReader, readCloudCatalog, readCloudNavigation } from "./reader";
import type { CatalogTable } from "./model";

// Shared only within a React server request: navigation and catalog routes reuse
// overlapping relation reads, without persisting publication state between visits.
const readCatalogTable = cache(async (table: CatalogTable, locale: Locale) =>
  createAnonymousCatalogReader(getSupabasePublicConfig())(table, locale));

export async function loadCloudPublicCatalog(locale: Locale) {
  return readCloudCatalog(readCatalogTable, locale);
}
export async function loadCloudPublicNavigation(locale: Locale) {
  return readCloudNavigation(readCatalogTable, locale);
}
