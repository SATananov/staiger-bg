/** Studio-only settings: the existing BRANDED SQL contract is unchanged. */
export const STUDIO_PRESETS = ["A_pure_white", "B_premium_studio", "C_industrial_blue", "D_light_gray"] as const;
export const STUDIO_POSITIONS = ["tl", "tc", "tr", "ml", "mc", "mr", "bl", "bc", "br"] as const;
export type StudioPreset = typeof STUDIO_PRESETS[number];
export type StudioPosition = typeof STUDIO_POSITIONS[number];
export type StudioRenderSettings = {
  position: StudioPosition;
  preset: StudioPreset;
  includeLogo: boolean;
  logoWidthPercent: number;
  opacityPercent: number;
  marginPercent: number;
};
export const DEFAULT_STUDIO_SETTINGS: Readonly<StudioRenderSettings> = Object.freeze({
  preset: "D_light_gray", position: "tr", includeLogo: true,
  logoWidthPercent: 18, opacityPercent: 80, marginPercent: 3,
});
export function validateStudioRenderSettings(value: unknown): StudioRenderSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_settings");
  const r = value as Record<string, unknown>;
  const keys = ["position", "preset", "includeLogo", "logoWidthPercent", "opacityPercent", "marginPercent"];
  if (Object.keys(r).length !== keys.length || Object.keys(r).some(k => !keys.includes(k)) ||
    !STUDIO_PRESETS.includes(r.preset as StudioPreset) || !STUDIO_POSITIONS.includes(r.position as StudioPosition) || typeof r.includeLogo !== "boolean") throw new Error("invalid_settings");
  const bounded = (n: unknown, min: number, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= min && n <= max;
  if (!bounded(r.logoWidthPercent, 8, 24) || !bounded(r.opacityPercent, 30, 90) || !bounded(r.marginPercent, 1, 8)) throw new Error("invalid_settings");
  return { preset: r.preset as StudioPreset, position: r.position as StudioPosition, includeLogo: r.includeLogo,
    logoWidthPercent: r.logoWidthPercent, opacityPercent: r.opacityPercent, marginPercent: r.marginPercent };
}
