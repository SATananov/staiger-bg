export const HERO_SECTIONS = ["rentals", "sales", "service", "transport", "projects"] as const;
export type HeroSection = (typeof HERO_SECTIONS)[number];
export const INITIAL_HERO_SECTION: HeroSection = "rentals";
export const HERO_INTERVAL_MS = 7000;
export function wrapHeroIndex(index:number):number {
  return ((index % HERO_SECTIONS.length) + HERO_SECTIONS.length) % HERO_SECTIONS.length;
}
export function heroCanAdvance(state:{paused:boolean;hovered:boolean;focused:boolean;reducedMotion:boolean;hidden:boolean;dialogOpen:boolean}):boolean {
  return !Object.values(state).some(Boolean);
}
