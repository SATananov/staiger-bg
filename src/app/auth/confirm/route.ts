import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeAdminReturnPath } from "@/lib/admin/permissions";
import { authCallbackMode } from "@/lib/admin/password-security";
import { getSiteOrigin, getSupabasePublicConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  let siteOrigin: string;
  try { siteOrigin = getSiteOrigin(); } catch {
    return new NextResponse("Authentication callback is not configured.", {
      status: 503, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  }
  const redirectTo = (path: string) => {
    const response = NextResponse.redirect(new URL(path, siteOrigin));
    response.headers.set("Cache-Control", "private, no-store, max-age=0");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  };
  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const tokenHash = url.searchParams.get("token_hash") ?? "";
  const mode = authCallbackMode(code, tokenHash, url.searchParams.get("type") ?? "");
  if (!mode) return redirectTo("/admin/login?invalid=1");
  const destination = mode === "recovery" ? "/admin/password/update"
    : mode === "invite" ? "/admin/activate"
    : safeAdminReturnPath(url.searchParams.get("next"));
  const response = redirectTo(destination);
  let config;
  try { config = getSupabasePublicConfig(); } catch { return redirectTo("/admin/unavailable"); }
  try {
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
    const { error } = mode === "code"
      ? await supabase.auth.exchangeCodeForSession(code)
      : await supabase.auth.verifyOtp({ token_hash: tokenHash, type: mode });
    if (error) return redirectTo("/admin/login?invalid=1");
    return response;
  } catch {
    return redirectTo("/admin/login?invalid=1");
  }
}
