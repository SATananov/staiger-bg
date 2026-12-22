import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeAdminReturnPath } from "@/lib/admin/permissions";
import { getSiteOrigin, getSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  let siteOrigin: string;
  try { siteOrigin = getSiteOrigin(); } catch { return new NextResponse("Authentication callback is not configured.", { status: 503, headers: { "Cache-Control": "no-store" } }); }
  const tokenHash = url.searchParams.get("token_hash") ?? "";
  const rawType = url.searchParams.get("type") ?? "";
  const destination = safeAdminReturnPath(url.searchParams.get("next"), "/admin");
  const response = NextResponse.redirect(new URL(destination, siteOrigin));
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  const code = url.searchParams.get("code") ?? "";
  const useCode = !tokenHash && code.length > 0 && code.length <= 2048;
  const useTokenHash = tokenHash.length > 0 && tokenHash.length <= 2048 && ["invite", "recovery"].includes(rawType);
  if (!useCode && !useTokenHash) {
    return NextResponse.redirect(new URL("/admin/login?invalid=1", siteOrigin), { headers: { "Cache-Control": "no-store" } });
  }
  let config;
  try { config = getSupabasePublicConfig(); } catch { return NextResponse.redirect(new URL("/admin/unavailable", siteOrigin)); }
  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", httpOnly: false },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });
  const { error } = useCode
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash, type: rawType as "invite" | "recovery" });
  if (error) return NextResponse.redirect(new URL("/admin/login?invalid=1", siteOrigin), { headers: { "Cache-Control": "no-store" } });
  return response;
}
