import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import type { Locale } from "@/config/locales";
import { loadCloudPublicCatalog, loadCloudPublicNavigation } from "./server";
import { createAnonymousGalleryReader } from "./reader";
import { projectPublicGallery } from "./media-contract";
import { cloudCatalogEnabled } from "./ui-model";
import type { CloudOffer } from "./model";

export const isCloudCatalogEnabled = () => cloudCatalogEnabled(process.env.STAIGER_CLOUD_PUBLIC_CATALOG);
// null means disabled. A failed cloud read must never select legacy or empty inventory.
export const readEnabledCloudCatalog = cache(async (locale:Locale) => {
  if (!isCloudCatalogEnabled()) return null;
  await connection();
  return loadCloudPublicCatalog(locale).catch(() => "unavailable" as const);
});
export const readEnabledCloudNavigation = cache(async (locale:Locale) => {
  if (!isCloudCatalogEnabled()) return null;
  await connection();
  return loadCloudPublicNavigation(locale).catch(() => "unavailable" as const);
});
const readGallery = cache(async (listingId:string) => createAnonymousGalleryReader(getSupabasePublicConfig())(listingId));
export async function readCloudOfferGallery(offer:CloudOffer) {
  if (!isCloudCatalogEnabled()) throw Error("Cloud catalog is disabled");
  return projectPublicGallery(offer.machine.id,offer.machine.title,await readGallery(offer.machine.id));
}
