import test from "node:test";
import assert from "node:assert/strict";
import {dashboardWorkspaces} from "../../src/lib/admin/dashboard-workspaces.ts";

test("dashboard workspaces respect navigation permissions",()=>{
 assert.deepEqual(dashboardWorkspaces(["clerk"]),[]);
 assert.ok(dashboardWorkspaces(["admin"]).includes("/admin/workspace/customers"));
 assert.ok(!dashboardWorkspaces(["editor"]).includes("/admin/workspace/customers"));
 assert.ok(dashboardWorkspaces(["editor"]).includes("/admin/workspace/media-studio"));
 assert.equal(dashboardWorkspaces(["owner"]).length,6);
});
