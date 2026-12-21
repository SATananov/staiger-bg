import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = (path: string) => readFile(new URL(path, import.meta.url), "utf8");

test("machine dossier separates overview, sale, and rental editor surfaces", async () => {
  const page = await source("../../src/app/admin/workspace/machines/[machineId]/page.tsx");
  assert.match(page, /activeTab === "overview" && <>/);
  assert.match(page, /activeTab === "sale" \|\| activeTab === "rental"/);
  assert.match(page, /filter\(kind => activeTab === kind\)/);
  assert.match(page, /DossierNavigationGuard/);
  assert.match(page, /aria-label="Раздели на машинното досие · долна навигация"/);
  assert.match(page, /dossierTabs[^\r\n]*aria-current=\{activeTab\s*===\s*key/);
  assert.match(page, /dossierBottomNavLinks[^\r\n]*href=\{returnTo\}[^\r\n]*href="#machine-title"/);
  for (const tab of ["overview", "specifications", "gallery", "documents", "sale", "rental", "translations", "history"]) assert.ok(page.includes(`"${tab}"`));
});

test("reusable image previews require the authenticated reusable-image RPC and only sign thumbnails", async () => {
  const route = await source("../../src/app/api/admin/media/[assetId]/preview/route.ts");
  assert.ok(route.includes("phase083_list_reusable_machine_images"));
  assert.ok(route.includes("reusable.some((item: { asset_id?: string }) => item.asset_id === assetId)"));
  assert.ok(route.includes('variant !== "thumbnail"'));
  assert.ok(route.includes('.eq("storage_bucket", "machine-images")'));
  assert.ok(route.includes('"Cache-Control": "private, no-store, max-age=0"'));
});

test("specification source evidence is available in collapsed details without duplicate labels", async () => {
  const form = await source("../../src/app/admin/workspace/machines/specification-form.tsx");
  assert.match(form, /<details className=\{styles\.sourceValueDetails\}><summary><AdminText text="Оригинална стойност от източника"\/>/);
  assert.ok(form.includes('text="Стойност"'));
  assert.ok(!form.includes(" · изходно: "));
});

test("dossier navigation warns before discarding edited forms", async () => {
  const guard = await source("../../src/app/admin/workspace/machines/dossier-navigation-guard.tsx");
  assert.match(guard, /Имате незапазени промени/);
  assert.match(guard, /beforeunload/);
  assert.match(guard, /preventDefault\(\)/);
});

test("availability list exposes existing rental and sale status vocabulary", async () => {
  const page = await source("../../src/app/admin/workspace/[module]/page.tsx");
  for (const status of ["unknown", "available", "reserved", "rented", "unavailable", "sold", "withdrawn"]) {
    assert.ok(page.includes(`"${status}"`), `missing supported status ${status}`);
  }
});

test("offer edit links open the matching dossier section", async () => {
  const page = await source("../../src/app/admin/workspace/[module]/page.tsx");
  assert.ok((await source("../../src/app/admin/workspace/machines/offer-visual.tsx")).includes("?tab=${kind}"));
  assert.ok(page.includes("?tab=${r.kind}"));
});

test("dashboard M09 and other-source metrics use matching machine-list filters", async () => {
  const dashboard = await source("../../src/app/admin/page.tsx");
  const machines = await source("../../src/app/admin/workspace/machines/page.tsx");
  assert.ok(dashboard.includes('like("catalog_number", "M09-%")'));
  assert.ok(dashboard.includes('href="/admin/workspace/machines?source=m09"'));
  assert.ok(dashboard.includes('href="/admin/workspace/machines?source=other"'));
  assert.match(machines, /s\.source\s*===\s*"m09"/);
  assert.match(machines, /s\.source\s*===\s*"other"/);
});

test("dashboard offer metrics count the exact sale or rental rows their links filter", async () => {
  const dashboard = await source("../../src/app/admin/page.tsx");
  for (const [kind, label] of [["sale", "Чернови на продажби"], ["rental", "Чернови наеми"]] as const) {
    assert.ok(dashboard.includes(`eq("kind", "${kind}").eq("publication_status", "draft")`));
    assert.ok(dashboard.includes(`href="/admin/workspace/${kind === "sale" ? "sales" : "rentals"}?publication=draft"`));
    assert.ok(dashboard.includes(`label="${label}"`));
  }
  for (const [kind, label] of [["sale", "Публикувани продажби"], ["rental", "Публикувани наеми"]] as const) {
    assert.ok(dashboard.includes(`eq("kind", "${kind}").eq("publication_status", "published")`));
    assert.ok(dashboard.includes(`href="/admin/workspace/${kind === "sale" ? "sales" : "rentals"}?publication=published"`));
    assert.ok(dashboard.includes(`label="${label}"`));
  }
});

test("sales and rentals expose publication filters and route creation through a chosen dossier", async () => {
  const offers = await source("../../src/app/admin/workspace/[module]/page.tsx");
  const machines = await source("../../src/app/admin/workspace/machines/page.tsx");
  assert.ok(offers.includes('name="publication"'));
  assert.ok(offers.includes("?create=${kind}"));
  assert.match(machines, /s\.create\s*===\s*"sale"/);
  assert.match(machines, /s\.create\s*===\s*"rental"/);
});

test("central media actions reuse authorized machine preview and classification filtering", async () => {
  const page = await source("../../src/app/admin/workspace/[module]/page.tsx");
  assert.ok(page.includes('source_provenance->>source_media_classification'));
  assert.ok(page.includes("variant=main"));
  assert.ok(page.includes("?tab=gallery"));
});

test("unresolved source evidence is read only through an MFA-gated Owner/Admin RPC", async () => {
  const page = await source("../../src/app/admin/workspace/machines/[machineId]/page.tsx");
  const migration = await source("../../supabase/migrations/20261213000400_m11_machine_source_evidence.sql");
  assert.ok(page.includes("phase11_machine_unresolved_specification_evidence"));
  assert.ok(page.includes("unresolvedEvidence.map"));
  assert.ok(migration.includes("COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'"));
  assert.ok(migration.includes("private.has_role('owner') OR private.has_role('admin')"));
  assert.ok(migration.includes("REVOKE ALL ON FUNCTION public.phase11_machine_unresolved_specification_evidence(uuid) FROM PUBLIC,anon"));
});

test("documents library retains the detailed approved filter RPC and accessible titles", async () => {
  const page = await source("../../src/app/admin/workspace/documents/page.tsx");
  assert.ok(page.includes("phase085_document_library_page"));
  for (const field of ["p_category", "p_manufacturer", "p_document_language", "p_classification", "p_visibility", "p_status"]) assert.ok(page.includes(field));
  assert.ok(page.includes('r.title_by_locale?.["bg-BG"]'));
});
