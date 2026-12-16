import "server-only";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import type { Locale } from "@/config/locales";
import { createAnonymousCatalogReader, readCloudCatalog } from "./reader";

// Foundation only. Not connected to public routes until secure media and publication acceptance.
export async function loadCloudPublicCatalog(locale: Locale) {
  return readCloudCatalog(createAnonymousCatalogReader(getSupabasePublicConfig()), locale);
}
