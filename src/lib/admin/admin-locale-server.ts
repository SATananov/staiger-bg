import "server-only";
import { cookies } from "next/headers";
import { resolveStaffLocale, STAFF_LOCALE_COOKIE } from "./staff-locale";
export async function getAdminLocale() {
  return resolveStaffLocale((await cookies()).get(STAFF_LOCALE_COOKIE)?.value);
}
