import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleAdminNavigation } from "../../src/lib/admin/phase07-navigation.ts";

test("daily rental work is first for authorized staff", () => {
  const groups = visibleAdminNavigation(["admin"]);
  assert.equal(groups[0]?.items[0]?.href, "/admin");
  assert.deepEqual(groups[1]?.items.map(item => item.href), [
    "/admin/workspace/rental-requests",
    "/admin/workspace/availability",
    "/admin/workspace/services/requests",
    "/admin/workspace/inquiries",
  ]);
});

test("navigation has unique routes and protects operational and owner sections", () => {
  for (const role of ["owner", "admin", "editor", "clerk", "employee"] as const) {
    const paths = visibleAdminNavigation([role]).flatMap(group => group.items.map(item => item.href));
    assert.equal(new Set(paths).size, paths.length);
    assert.equal(paths.includes("/admin/staff"), role === "owner");
    assert.equal(paths.includes("/admin/workspace/rental-requests"), role === "owner" || role === "admin");
    assert.equal(paths.includes("/admin/workspace/inquiries"), role === "owner" || role === "admin");
  }
});
