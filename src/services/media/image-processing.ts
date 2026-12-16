import sharp from "sharp";
import { MEDIA_LIMITS } from "./buckets.ts";
import { sha256 } from "./object-path.ts";
import type { ImageVariant, ValidatedMediaFile } from "./types.ts";

export interface ImageDerivative {
  variant: Exclude<ImageVariant, "branded">;
  bytes: Buffer;
  mimeType: "image/webp";
  sha256: string;
  width: 1600 | 400;
  height: 1200 | 300;
}

function industrialCanvas(width: number, height: number): Buffer {
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8FAFC"/><stop offset="1" stop-color="#DEE5ED"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`);
}

export async function generateImageDerivatives(
  source: ValidatedMediaFile,
  options: { approvedTransparentCutout?: boolean } = {},
): Promise<[ImageDerivative, ImageDerivative]> {
  if (!source.mimeType.startsWith("image/")) throw new Error("Image derivatives require a validated image.");
  const keepTransparency = source.hasAlpha && !options.approvedTransparentCutout;
  const build = async (variant: Exclude<ImageVariant, "branded">): Promise<ImageDerivative> => {
    const dimensions = variant === "main" ? MEDIA_LIMITS.main : MEDIA_LIMITS.thumbnail;
    const resized = await sharp(source.bytes, { failOn: "error", limitInputPixels: MEDIA_LIMITS.maxPixels })
      .rotate()
      .ensureAlpha()
      .resize(dimensions.width, dimensions.height, {
        fit: "contain",
        position: "centre",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
        withoutEnlargement: false,
      })
      .png()
      .toBuffer();
    const pipeline = keepTransparency
      ? sharp(resized)
      : sharp(industrialCanvas(dimensions.width, dimensions.height)).composite([{ input: resized }]);
    const result = await pipeline.webp({ quality: dimensions.quality, effort: 5, smartSubsample: true }).toBuffer();
    return {
      variant,
      bytes: result,
      mimeType: "image/webp",
      sha256: sha256(result),
      width: dimensions.width,
      height: dimensions.height,
    };
  };
  return [await build("main"), await build("thumbnail")];
}
