import type { MachineImageVariant } from "../types/equipment";

export type PublicWatermarkMode = boolean | "auto";
export type PublicVisual = {
  src: string;
  thumbnailSrc?: string;
  variant?: MachineImageVariant;
};

const priority: Record<MachineImageVariant, number> = {
  studio: 400,
  branded: 300,
  main: 200,
  original: 190,
  legacy: 180,
  thumbnail: 10,
};

export function isLegacyCatalogVisual(src: string | null | undefined): boolean {
  return typeof src === "string" && src.startsWith("/api/legacy-catalog-image/");
}

export function normalizePublicVisualVariant<T extends Pick<PublicVisual, "src" | "variant">>(image: T | null | undefined): MachineImageVariant | undefined {
  if (!image) return undefined;
  if (image.variant) return image.variant;
  if (isLegacyCatalogVisual(image.src)) return "legacy";
  return undefined;
}

export function publicVisualPriority<T extends Pick<PublicVisual, "src" | "variant">>(image: T): number {
  const variant = normalizePublicVisualVariant(image);
  return variant ? priority[variant] : 100;
}

export function orderPublicVisuals<T extends Pick<PublicVisual, "src" | "variant">>(images: readonly T[]): T[] {
  return [...images]
    .map((image, index) => ({ image, index, score: publicVisualPriority(image) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.image);
}

export function bestPublicVisual<T extends Pick<PublicVisual, "src" | "variant">>(images: readonly T[]): T | null {
  return orderPublicVisuals(images)[0] ?? null;
}

export function shouldUsePublicWatermark<T extends Pick<PublicVisual, "src" | "variant">>(image: T | null | undefined, requested: PublicWatermarkMode = "auto"): boolean {
  if (!image || requested === false) return false;
  const variant = normalizePublicVisualVariant(image);
  if (variant === "studio" || variant === "branded") return false;
  if (variant === "legacy" || variant === "original" || variant === "main") return true;
  return requested === true ? !isLegacyCatalogVisual(image.src) : isLegacyCatalogVisual(image.src);
}
