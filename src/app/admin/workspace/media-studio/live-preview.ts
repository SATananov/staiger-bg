import type { BrandingSettings } from "@/services/media/branding-settings";

export type LiveLogoStyle = {
  width: string;
  opacity: number;
  top: string;
  right: string;
  left?: string;
  transform?: string;
};

export type RenderDimensions = { width: number; height: number };

/** Matches the server renderer's fit-inside, no-enlargement output canvas. */
export function getRendererCanvasDimensions(width: number, height: number): RenderDimensions {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return { width: 1, height: 1 };
  const scale = Math.min(1, 1600 / width, 1200 / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Percentages are derived from the same rounded output pixels as branding.ts. */
export function getLiveLogoStyle(settings: BrandingSettings, canvas: RenderDimensions): LiveLogoStyle {
  const logoWidthPx = Math.max(1, Math.round(canvas.width * settings.logoWidthPercent / 100));
  const marginXPx = Math.round(canvas.width * settings.marginPercent / 100);
  const marginYPx = Math.round(canvas.height * settings.marginPercent / 100);
  if (settings.logoXPercent !== undefined && settings.logoYPercent !== undefined) {
    return {right: "auto", width: `${logoWidthPx/canvas.width*100}%`, opacity:settings.opacityPercent/100,
      left: `${settings.logoXPercent}%`,top: `${settings.logoYPercent}%`,
      transform:`translate(-${settings.logoXPercent}%, -${settings.logoYPercent}%)`};
  }
  return {
    width: `${logoWidthPx / canvas.width * 100}%`,
    opacity: settings.opacityPercent / 100,
    top: `${marginYPx / canvas.height * 100}%`,
    right: `${marginXPx / canvas.width * 100}%`,
  };
}

