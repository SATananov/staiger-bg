import "server-only";
import {cookies} from "next/headers";
import {PREFERENCES_COOKIE,readPreferencesCookie} from "./preferences-model";
export async function getAdminPreferences(){
  return readPreferencesCookie((await cookies()).get(PREFERENCES_COOKIE)?.value);
}
