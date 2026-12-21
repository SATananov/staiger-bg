import "server-only";
import { measureCloudRead } from "./read-timing";
import { cache } from "react";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import type { Locale } from "@/config/locales";
import { createAnonymousCatalogReader, readCloudCatalog, readCloudNavigation } from "./reader";
import type { CatalogTable } from "./model";
import {readPublicCalendar} from "./calendar-reader";

// Shared only within a React server request: navigation and catalog routes reuse
// overlapping relation reads, without persisting publication state between visits.
const readCatalogTable = cache(async (table: CatalogTable, locale: Locale) =>
  measureCloudRead(`table.${table}.${locale}`, () => createAnonymousCatalogReader(getSupabasePublicConfig())(table, locale)));

export async function loadCloudPublicCatalog(locale: Locale) {
  return measureCloudRead(`catalog.total.${locale}`, async () => {
    const [catalog,calendar]=await Promise.all([readCloudCatalog(readCatalogTable, locale),measureCloudRead("calendar", () => readPublicCalendar())]);
    return {...catalog,offers:catalog.offers.map(offer=>({...offer,machine:{...offer.machine,calendar:calendar[offer.machine.id]}}))};
  });
}
export async function loadCloudPublicNavigation(locale: Locale) {
  return measureCloudRead(`navigation.total.${locale}`, () => readCloudNavigation(readCatalogTable, locale));
}

