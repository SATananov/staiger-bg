export type BrandingSettings = {
  logoWidthPercent: number;
  opacityPercent: number;
  marginPercent: number;
};

export const DEFAULT_BRANDING_SETTINGS: Readonly<BrandingSettings> = Object.freeze({
  logoWidthPercent: 18,
  opacityPercent: 80,
  marginPercent: 3,
});

export function validateBrandingSettings(value: unknown): BrandingSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_settings");
  const record = value as Record<string, unknown>;
  const values = [record.logoWidthPercent, record.opacityPercent, record.marginPercent];
  if (values.some((item) => typeof item !== "number" || !Number.isInteger(item))) throw new Error("invalid_settings");
  const [logoWidthPercent, opacityPercent, marginPercent] = values as number[];
  if (logoWidthPercent! < 8 || logoWidthPercent! > 24 || opacityPercent! < 30 || opacityPercent! > 90 || marginPercent! < 1 || marginPercent! > 8) {
    throw new Error("invalid_settings");
  }
  return { logoWidthPercent: logoWidthPercent!, opacityPercent: opacityPercent!, marginPercent: marginPercent! };
}
