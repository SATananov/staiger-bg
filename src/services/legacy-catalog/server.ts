import "server-only";
import { cache } from "react";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { headers } from "next/headers";
import { parseLegacySnapshot, selectOffers, photoImage, categoryCover, type LegacySnapshot } from "./model";
import { localizeLegacyCategory } from "./localization";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import type { Locale } from "@/config/locales";
export async function legacyPreviewRoot():Promise<string|null>{
  if(process.env.NODE_ENV!=="development"||!process.env.STAIGER_LEGACY_PREVIEW_ROOT)return null;
  const root=await realpath(process.env.STAIGER_LEGACY_PREVIEW_ROOT),project=await realpath(process.cwd());
  const rel=path.relative(project,root);if(!rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))throw Error("Legacy preview data must be outside the repository");
  return root;
}
export async function loadLegacyCatalog():Promise<LegacySnapshot|null>{
  const root=await legacyPreviewRoot();if(!root)return null;
  const file=path.join(root,"catalog.json");if(await realpath(file)!==file||(await stat(file)).size>16*1024*1024)throw Error("Invalid local legacy catalog file");
  return parseLegacySnapshot(JSON.parse(await readFile(file,"utf8")));
}
export const readLegacyCatalog=cache(async()=>{if(process.env.NODE_ENV!=="development"||!process.env.STAIGER_LEGACY_PREVIEW_ROOT)return null;await connection();const requestHeaders=await headers();const host=requestHeaders.get("host")??"";const forwarded=requestHeaders.get("x-forwarded-host");const local=/^(localhost|127\.0\.0\.1)(:\d+)?$/i;if(!local.test(host)||(forwarded&&!local.test(forwarded)))return null;return loadLegacyCatalog();});
export function legacyCategories(snapshot:LegacySnapshot,kind:CatalogKind,locale:Locale):EquipmentCategory[]{
  return snapshot.categories.flatMap(c=>{const offers=selectOffers(snapshot,kind,c.slug);if(!offers.length)return [];const own=categoryCover(snapshot,kind,c.slug),reference=!own&&kind==="rentals"?categoryCover(snapshot,"sales",c.slug):undefined,cover=own??reference;
    const note=reference?{bg:"Илюстрация на категорията · от каталога за продажби",en:"Category illustration · from the sales catalogue",el:"Εικόνα κατηγορίας · από τον κατάλογο πωλήσεων",sr:"Ilustracija kategorije · iz kataloga prodaje"}[locale]:undefined;
    const category=localizeLegacyCategory({id:c.slug,slug:c.slug,name:c.name,kind,galleryNote:note},locale);
    return [{...category,gallery:cover?[photoImage(cover.photo,category.name)]:[]}];});
}
