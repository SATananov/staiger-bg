import { validateStudioRenderSettings, type StudioPreset, type StudioRenderSettings } from "../../../../services/media/studio-preview-settings.ts";

export const STUDIO_PREFERENCE_KEY = "staiger-media-studio-preferences-v1";
export const STUDIO_SWATCHES: ReadonlyArray<{ preset: StudioPreset; label: string; background: string }> = [
  { preset: "D_light_gray", label: "Светлосив", background: "#ebedef" },
  { preset: "A_pure_white", label: "Чисто бял", background: "#ffffff" },
  { preset: "B_premium_studio", label: "Премиум студио", background: "linear-gradient(#f9fafc, #dbe1e8)" },
  { preset: "C_industrial_blue", label: "Индустриално син", background: "linear-gradient(#e0ebf3, #8ba2b5)" },
];

export function parseStudioPreference(raw: string | null): StudioRenderSettings | null {
  if (!raw) return null;
  try { return validateStudioRenderSettings(JSON.parse(raw)); } catch { return null; }
}

export function canAutoRefreshStudio(token: string, requiresConfirmation: boolean, confirmed: boolean): boolean {
  return /^[0-9a-f]{64}$/.test(token) && (!requiresConfirmation || confirmed);
}

export function variantReviewLabel(status: string): string {
  switch (status) {
    case "draft": return "Чернова";
    case "review": case "in_review": case "pending": return "За преглед";
    case "approved": return "Одобрена";
    case "rejected": return "Отхвърлена";
    default: return "Неопределен статус";
  }
}
