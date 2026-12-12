import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { countDataState, stateLabel, type AdminDataState } from "../../src/lib/admin/data-state.ts";
import { LEGACY_VIEWS, visibleAdminNavigation, WORKSPACE_MODULES } from "../../src/lib/admin/phase07-navigation.ts";

const source = (path: string) => readFile(new URL(`../../${path}`, import.meta.url), "utf8");
const routes = (groups: ReturnType<typeof visibleAdminNavigation>) => groups.flatMap((group) => group.items.map((item) => item.href));

test("role-aware navigation preserves permission boundaries", () => {
  const editor = routes(visibleAdminNavigation(["editor"]));
  const admin = routes(visibleAdminNavigation(["admin"]));
  const owner = routes(visibleAdminNavigation(["owner"]));
  assert.ok(editor.includes("/admin"));
  assert.ok(editor.includes("/admin/legacy"));
  assert.ok(!editor.includes("/admin/workspace/media"));
  assert.ok(editor.includes("/admin/workspace/documents"));
  assert.ok(!editor.includes("/admin/staff"));
  assert.ok(admin.includes("/admin/workspace/media"));
  assert.ok(admin.includes("/admin/workspace/documents"));
  assert.ok(!admin.includes("/admin/staff"));
  assert.ok(owner.includes("/admin/workspace/documents"));
  assert.ok(owner.includes("/admin/staff"));
  assert.ok(owner.includes("/admin/audit"));
});

test("dashboard count states distinguish confirmed zero, permission denial and failures", () => {
  assert.deepEqual(countDataState(0), { kind: "ready", value: 0 });
  assert.equal(countDataState(null).kind, "unavailable");
  assert.equal(countDataState(null, "42501").kind, "permission_denied");
  assert.equal(countDataState(null, "PGRST301").kind, "permission_denied");
  assert.equal(countDataState(null, "XX000").kind, "error");
  assert.equal(countDataState(-1).kind, "unavailable");
  assert.equal(countDataState(Number.MAX_SAFE_INTEGER + 1).kind, "unavailable");
});

test("loading, empty, unavailable, error, denied and planned states have distinct labels", () => {
  const states: AdminDataState<unknown>["kind"][] = ["loading", "empty", "unavailable", "error", "permission_denied", "not_implemented"];
  const labels = states.map((kind) => stateLabel({ kind } as AdminDataState<unknown>));
  assert.equal(new Set(labels).size, states.length);
  assert.ok(labels.every((label) => label.length > 0));
});

test("all Phase 07 future views have server-side AAL2 route gates", async () => {
  const workspaceRoute = await source("src/app/admin/workspace/[module]/page.tsx");
  const legacyViewRoute = await source("src/app/admin/legacy/[view]/page.tsx");
  const legacyOverviewRoute = await source("src/app/admin/legacy/page.tsx");
  const auditRoute = await source("src/app/admin/audit/page.tsx");
  for (const route of [workspaceRoute, legacyViewRoute, legacyOverviewRoute]) {
    assert.match(route, /requireStaffPage\("admin:read"\)/);
  }
  assert.match(auditRoute, /requireStaffPage\("staff:manage"\)/);
  assert.match(workspaceRoute, /requireStaffPage\(item\.permission\)/);
  assert.match(legacyViewRoute, /requireStaffPage\(item\.permission\)/);
  assert.match(workspaceRoute, /notFound\(\)/);
  assert.match(legacyViewRoute, /notFound\(\)/);
  assert.equal(WORKSPACE_MODULES.length, 14);
  assert.equal(LEGACY_VIEWS.length, 10);
});

test("M09 history is kept off live dashboard and review routes perform no data writes", async () => {
  const dashboard = await source("src/app/admin/page.tsx");
  const legacy = await source("src/app/admin/legacy/page.tsx");
  const legacyViews = await source("src/app/admin/legacy/[view]/page.tsx");
  assert.match(dashboard, /getStaffAccess\("admin:read"\)/);
  assert.doesNotMatch(dashboard, /388|3\s*281|63\s*383|sourceMetrics/i);
  assert.match(legacy, /Исторически метрики на M09/);
  assert.match(legacy, /не текущи машини, цени, наличности/);
  assert.match(legacy, /3 481/);
  assert.doesNotMatch(legacy + legacyViews, /\.from\(|\.rpc\(|\.insert\(|\.upsert\(|\.update\(|\.delete\(/);
});

test("M10-PILOT is ordered after Phase 08 and before Phase 09 in canonical plan", async () => {
  const plan = await source("docs/MASTER_PLAN.md");
  const pilot = plan.indexOf("| M10-PILOT |");
  const phase09 = plan.indexOf("| 09 |", pilot);
  assert.ok(pilot > 0 && phase09 > pilot);
  assert.match(plan, /PHASE 12 \/ M10 full integration/);
});

