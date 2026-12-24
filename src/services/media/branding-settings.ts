export type BrandingSettings = {
  logoWidthPercent: number;
  opacityPercent: number;
  marginPercent: number;
  logoXPercent?: number;
  logoYPercent?: number;
};

export const DEFAULT_BRANDING_SETTINGS: Readonly<BrandingSettings> = Object.freeze({
  logoWidthPercent: 18, opacityPercent: 80, marginPercent: 3,
});

export function validateBrandingSettings(value: unknown): BrandingSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_settings");
  const r=value as Record<string,unknown>;
  const bounded=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=min&&n<=max;
  if (!bounded(r.logoWidthPercent,8,24)||!bounded(r.opacityPercent,30,90)||!bounded(r.marginPercent,1,8)) throw new Error("invalid_settings");
  const result:BrandingSettings={logoWidthPercent:r.logoWidthPercent,opacityPercent:r.opacityPercent,marginPercent:r.marginPercent};
  if (r.logoXPercent!==undefined||r.logoYPercent!==undefined) {
    if (!bounded(r.logoXPercent,0,100)||!bounded(r.logoYPercent,0,100)) throw new Error("invalid_settings");
    result.logoXPercent=r.logoXPercent; result.logoYPercent=r.logoYPercent;
  }
  return result;
}

