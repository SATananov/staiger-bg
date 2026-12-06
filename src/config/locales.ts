export const locales = ["bg", "en", "el", "sr"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "bg";
export const isLocale = (value: string): value is Locale => locales.includes(value as Locale);
export const localeNames: Record<Locale, string> = { bg: "Български", en: "English", el: "Ελληνικά", sr: "Srpski" };
