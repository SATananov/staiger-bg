import { isLocale, type Locale } from "../../config/locales.ts";

export const STAFF_LOCALE_COOKIE = "staiger_public_locale";

export function parseStaffLocale(value: unknown): Locale | null {
  return typeof value === "string" && isLocale(value) ? value : null;
}

export function resolveStaffLocale(...values: unknown[]): Locale {
  for (const value of values) {
    const locale = parseStaffLocale(value);
    if (locale) return locale;
  }
  return "bg";
}

export function publicHomepagePath(locale: Locale): string {
  return `/${locale}`;
}
