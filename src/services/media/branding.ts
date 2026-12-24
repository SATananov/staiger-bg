import { createHash } from "node:crypto";
import sharp from "sharp";
import { MEDIA_LIMITS } from "./buckets.ts";
import { sha256 } from "./object-path.ts";
import { validateBrandingSettings, type BrandingSettings } from "./branding-settings.ts";

export { DEFAULT_BRANDING_SETTINGS, validateBrandingSettings } from "./branding-settings.ts";

export const BRANDING_ENGINE_VERSION = "staiger-branding-v1";
export const BRAND_LOGO_ASSET = "/images/brand/logo-vector.svg";

export type BrandedImage = {
  bytes: Buffer;
  sha256: string;
  width: number;
  height: number;
  mimeType: "image/webp";
};

export function createBrandingKey(input: { sourceSha256: string; logoBytes: Buffer; settings: BrandingSettings }): string {
  if (!/^[0-9a-f]{64}$/i.test(input.sourceSha256)) throw new Error("invalid_source_digest");
  const canonical = JSON.stringify({
    engine: input.settings.logoXPercent === undefined ? BRANDING_ENGINE_VERSION : "staiger-branding-v2",
    source: input.sourceSha256.toLowerCase(),
    logo: sha256(input.logoBytes),
    settings: input.settings,
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export function brandedObjectKey(sourceAssetId: string, brandingKey: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sourceAssetId)
    || !/^[0-9a-f]{64}$/.test(brandingKey)) throw new Error("invalid_branding_object_identity");
  return `branded/${sourceAssetId.toLowerCase()}/${brandingKey}.webp`;
}

/**
 * Creates a new private WebP from original bytes. The original Buffer is only
 * read; orientation is normalized and the complete source canvas is retained.
 */
export async function renderBrandedImage(input: {
  originalBytes: Buffer;
  logoBytes: Buffer;
  settings: BrandingSettings;
}): Promise<BrandedImage> {
  const settings = validateBrandingSettings(input.settings);
  if (input.originalBytes.length < 1 || input.originalBytes.length > MEDIA_LIMITS.maxImageBytes) throw new Error("unsupported_image");
  const source = sharp(input.originalBytes, { failOn: "error", limitInputPixels: MEDIA_LIMITS.maxPixels, animated: false });
  const sourceMetadata = await source.metadata();
  if (!sourceMetadata.width || !sourceMetadata.height || !["jpeg", "png", "webp"].includes(sourceMetadata.format ?? "")) throw new Error("unsupported_image");

  const normalized = await source
    .rotate()
    .resize({ width: MEDIA_LIMITS.main.width, height: MEDIA_LIMITS.main.height, fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 6 })
    .toBuffer({ resolveWithObject: true });
  const width = normalized.info.width;
  const height = normalized.info.height;
  const logoWidth = Math.max(1, Math.round(width * settings.logoWidthPercent / 100));
  const logo = await sharp(input.logoBytes, { density: 144, failOn: "error" })
    .resize({ width: logoWidth, withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (logo.info.channels !== 4) throw new Error("invalid_logo_asset");
  for (let offset = 3; offset < logo.data.length; offset += 4) {
    logo.data[offset] = Math.round(logo.data[offset]! * settings.opacityPercent / 100);
  }
  const logoPng = await sharp(logo.data, {
    raw: { width: logo.info.width, height: logo.info.height, channels: 4 },
  }).png().toBuffer();
  const marginX = Math.round(width * settings.marginPercent / 100);
  const marginY = Math.round(height * settings.marginPercent / 100);
  if (settings.logoXPercent === undefined && (marginX + logo.info.width >= width || marginY + logo.info.height >= height)) throw new Error("invalid_logo_geometry");
  const free = settings.logoXPercent !== undefined && settings.logoYPercent !== undefined;
  if (logo.info.width > width || logo.info.height > height) throw new Error("invalid_logo_geometry");
  const left = free ? Math.round((width-logo.info.width)*settings.logoXPercent!/100) : width-marginX-logo.info.width;
  const top = free ? Math.round((height-logo.info.height)*settings.logoYPercent!/100) : marginY;
  const composed = await sharp(normalized.data)
    .composite([{ input: logoPng, left, top, blend: "over" }])
    .webp({ quality: MEDIA_LIMITS.main.quality, effort: 5, smartSubsample: true })
    .toBuffer({ resolveWithObject: true });
  return { bytes: composed.data, sha256: sha256(composed.data), width: composed.info.width, height: composed.info.height, mimeType: "image/webp" };
}

