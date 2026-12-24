import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseStaffLocale, publicHomepagePath, resolveStaffLocale, STAFF_LOCALE_COOKIE } from "../../src/lib/admin/staff-locale.ts";
import { terminateStaffSession } from "../../src/lib/admin/logout.ts";

test("staff locale accepts only configured public locales and falls back to Bulgarian", () => {
  assert.equal(parseStaffLocale("bg"), "bg");
  assert.equal(parseStaffLocale("en"), "en");
  assert.equal(parseStaffLocale("el"), "el");
  assert.equal(parseStaffLocale("sr"), "sr");
  assert.equal(parseStaffLocale("en-GB"), null);
  assert.equal(parseStaffLocale("https://example.test/en"), null);
  assert.equal(parseStaffLocale(["en"]), null);
  assert.equal(resolveStaffLocale("invalid", "el"), "el");
  assert.equal(resolveStaffLocale("invalid"), "bg");
  assert.deepEqual(["bg", "en", "el", "sr"].map((locale) => publicHomepagePath(resolveStaffLocale(locale))), ["/bg", "/en", "/el", "/sr"]);
  assert.equal(STAFF_LOCALE_COOKIE, "staiger_public_locale");
});

test("staff entrance keeps protected routes and session termination server-side", async () => {
  const proxy = await readFile(new URL("../../proxy.ts", import.meta.url), "utf8");
  const actions = await readFile(new URL("../../src/app/admin/actions.ts", import.meta.url), "utf8");
  const logout = await readFile(new URL("../../src/lib/admin/logout.ts", import.meta.url), "utf8");
  const footer = await readFile(new URL("../../src/components/site/site-shell.tsx", import.meta.url), "utf8");
  const footerLink = await readFile(new URL("../../src/components/site/staff-access-link.tsx", import.meta.url), "utf8");
  const localeAction = await readFile(new URL("../../src/app/admin/staff-locale-actions.ts", import.meta.url), "utf8");
  const login = await readFile(new URL("../../src/app/admin/login/page.tsx", import.meta.url), "utf8");
  const adminHome = await readFile(new URL("../../src/app/admin/page.tsx", import.meta.url), "utf8");
  assert.match(proxy, /parseStaffLocale\(request\.nextUrl\.searchParams\.get\("lang"\)\)/);
  assert.match(proxy, /httpOnly:\s*true/);
  assert.match(footer, /<StaffAccessLink locale=\{locale\} label=\{t\.footer\.staffAccess\}/);
  assert.match(footerLink, /href=\{href\}/);
  assert.match(footerLink, /rememberStaffLocale\(locale\)/);
  assert.match(footerLink, /aria-label=\{label\}/);
  assert.match(localeAction, /cookieStore\.set\(STAFF_LOCALE_COOKIE, locale/);
  assert.match(login, /safeAdminReturnPath/);
  assert.match(login, /href=\{hrefFor\(locale, ""\)\}/);
  assert.match(adminHome, /redirect\(`\/admin\/login\$\{languageQuery\}`\)/);
  assert.match(actions, /terminateStaffSession\(\(options\) => supabase\.auth\.signOut\(options\)\)/);
  assert.match(logout, /scope: "global"/);
  assert.match(logout, /scope: "local"/);
  assert.match(actions, /if \(!terminated\) redirect\("\/admin\?logout=failed"\)/);
  assert.match(adminHome, /role="alert"/);
  assert.match(actions, /redirect\(publicHomepagePath\(locale\)\)/);
  assert.doesNotMatch(footer, /steiger-bg\.com|127\.0\.0\.1|localhost/);
});

test("successful global logout is confirmed without a local fallback", async () => {
  const calls: string[] = [];
  const terminated = await terminateStaffSession(async ({ scope }) => {
    calls.push(scope);
    return { error: null };
  });
  assert.equal(terminated, true);
  assert.deepEqual(calls, ["global"]);
});

test("successful local logout fallback confirms termination after a global error", async () => {
  const calls: string[] = [];
  const terminated = await terminateStaffSession(async ({ scope }) => {
    calls.push(scope);
    return { error: scope === "global" ? new Error("sanitized by caller") : null };
  });
  assert.equal(terminated, true);
  assert.deepEqual(calls, ["global", "local"]);
});

test("failed local logout fallback does not confirm termination", async () => {
  const calls: string[] = [];
  const terminated = await terminateStaffSession(async ({ scope }) => {
    calls.push(scope);
    return { error: new Error("never surfaced") };
  });
  assert.equal(terminated, false);
  assert.deepEqual(calls, ["global", "local"]);
});

test("thrown global and local logout failures do not confirm termination", async () => {
  const calls: string[] = [];
  const terminated = await terminateStaffSession(async ({ scope }) => {
    calls.push(scope);
    throw new Error("never surfaced");
  });
  assert.equal(terminated, false);
  assert.deepEqual(calls, ["global", "local"]);
});
