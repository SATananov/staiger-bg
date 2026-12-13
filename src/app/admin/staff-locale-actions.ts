"use server";

import { cookies } from "next/headers";
import { parseStaffLocale, STAFF_LOCALE_COOKIE } from "@/lib/admin/staff-locale";

export async function rememberStaffLocale(value: string): Promise<void> {
  const locale = parseStaffLocale(value);
  if (!locale) return;
  const cookieStore = await cookies();
  cookieStore.set(STAFF_LOCALE_COOKIE, locale, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
}
