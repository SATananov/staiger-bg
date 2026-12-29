import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { parseStaffLocale, STAFF_LOCALE_COOKIE } from "@/lib/admin/staff-locale";

export async function proxy(request: NextRequest) {
  request.headers.set("x-staiger-admin-path", request.nextUrl.pathname);
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key) {
    const supabase = createServerClient(url, key, {
      cookieOptions: { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production", httpOnly: false },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    });
    // getUser() verifies the identity and lets @supabase/ssr refresh cookie
    // sessions. Route handlers and pages still perform the full authorization.
    await supabase.auth.getUser();
  }
  const requestedLocale = parseStaffLocale(request.nextUrl.searchParams.get("lang"));
  if (requestedLocale) {
    response.cookies.set(STAFF_LOCALE_COOKIE, requestedLocale, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Vary", "Cookie");
  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/api/:path*", "/auth/confirm"],
};
