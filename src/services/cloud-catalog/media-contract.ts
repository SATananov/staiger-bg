import type { MachineImage } from "../../types/equipment";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const variants = new Set(["studio", "branded", "main"]);
const isId = (v: unknown): v is string => typeof v === "string" && uuid.test(v);
const isDimension = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v <= 100000;
export const publicCatalogMediaPath = (listingId: string, assetId: string) => {
  if (!isId(listingId) || !isId(assetId)) throw Error("Invalid catalog media identity");
  return `/api/public-catalog-media/${listingId}/${assetId}`;
};
function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
export function projectPublicGallery(listingId: string, title: string, rows: unknown): MachineImage[] {
  if (!isId(listingId) || !Array.isArray(rows) || rows.length > 1000) throw Error("Invalid gallery response");
  const links = new Set<string>();
  return rows.map((r: unknown) => {
    if (!isRecord(r) || !isId(r.link_id) || links.has(r.link_id) || !isId(r.asset_id) || !isId(r.thumbnail_id) ||
      typeof r.variant !== "string" || !variants.has(r.variant) || !isDimension(r.width_px) || !isDimension(r.height_px) ||
      (r.variant !== "main" && r.asset_id !== r.thumbnail_id)) throw Error("Invalid gallery row");
    links.add(r.link_id);
    return {src: publicCatalogMediaPath(listingId,r.asset_id), thumbnailSrc: publicCatalogMediaPath(listingId,r.thumbnail_id),
      variant: r.variant as "studio"|"branded"|"main", width: r.width_px, height: r.height_px, alt: title};
  });
}
export const MEDIA_URL_TTL_SECONDS = 60;
export async function resolvePublicCatalogMedia(input: {
  listingId: string; assetId: string; origin: string;
  lookup: (listingId: string, assetId: string) => Promise<unknown>;
  sign: (key: string, ttl: number) => Promise<unknown>;
}): Promise<string | null> {
  if (!isId(input.listingId) || !isId(input.assetId)) return null;
  const origin = new URL(input.origin);
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) throw Error("Invalid media origin");
  const rows = await input.lookup(input.listingId,input.assetId);
  if (!Array.isArray(rows) || rows.length !== 1) return null;
  const row: unknown = rows[0];
  if (!isRecord(row) || row.asset_id !== input.assetId || row.bucket_id !== "machine-images" || typeof row.object_key !== "string") return null;
  const key = row.object_key;
  if (key.length > 1024 || !key.endsWith(".webp") || !key.split("/").every(p => /^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(p) && p !== "." && p !== "..")) return null;
  const signed = await input.sign(key,MEDIA_URL_TTL_SECONDS);
  if (typeof signed !== "string") return null;
  const url = new URL(signed);
  const expectedPath = `/storage/v1/object/sign/machine-images/${key.split("/").map(encodeURIComponent).join("/")}`;
  if (url.origin !== origin.origin || url.username || url.password || url.pathname !== expectedPath || !url.searchParams.get("token") || url.hash) return null;
  return url.href;
}
