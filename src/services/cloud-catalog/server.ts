import "server-only";
import { cache } from "react";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import type { Locale } from "@/config/locales";
import { createAnonymousCatalogReader, readCloudCatalog, readCloudNavigation } from "./reader";
import type { CatalogTable } from "./model";
import {readPublicCalendar} from "./calendar-reader";

// Shared only within a React server request: navigation and catalog routes reuse
// overlapping relation reads, without persisting publication state between visits.
const readCatalogTable = cache(async (table: CatalogTable, locale: Locale) =>
  createAnonymousCatalogReader(getSupabasePublicConfig())(table, locale));

export async function loadCloudPublicCatalog(locale: Locale) {
  const [catalog,calendar]=await Promise.all([readCloudCatalog(readCatalogTable, locale),readPublicCalendar()]);
  return {...catalog,offers:catalog.offers.map(offer=>({...offer,machine:{...offer.machine,calendar:calendar[offer.machine.id]}}))};
}
export async function loadCloudPublicNavigation(locale: Locale) {
  return readCloudNavigation(readCatalogTable, locale);
}

