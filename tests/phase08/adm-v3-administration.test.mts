import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { canPerformAdminOperation, hasPermission, normalizeStaffRoles } from "../../src/lib/admin/permissions.ts";
import { visibleAdminNavigation } from "../../src/lib/admin/phase07-navigation.ts";
import { staffRoleLabel, staffStatus, invitationStatus } from "../../src/lib/admin/staff-display.ts";
import { parseActivitySummary } from "../../src/lib/admin/activity-model.ts";

const file = (path: string) => readFile(new URL("../../"+path,import.meta.url),"utf8");

test("new roles are allowlisted but have no catalogue, technical document or staff management permissions",()=>{
  assert.deepEqual(normalizeStaffRoles(["clerk","employee","clerk","super_admin","unknown"]),["clerk","employee"]);
  for (const role of ["clerk","employee"] as const) {
    for (const permission of ["admin:read","content:draft","content:publish","media:manage","staff:manage","documents:owner"] as const) assert.equal(hasPermission([role],permission),false);
    assert.equal(canPerformAdminOperation([role],"aal1","registry:read"),false);
    assert.equal(canPerformAdminOperation([role],"aal1","presence:touch"),false);
    assert.equal(canPerformAdminOperation([role],"aal2","registry:read"),true);
    assert.deepEqual(visibleAdminNavigation([role]).flatMap(g=>g.items.map(i=>i.href)),["/admin/workspace/photo-intake","/admin/workspace/register","/admin/workspace/settings"]);
  }
  assert.equal(hasPermission(["clerk"],"registry:write"),true);
  assert.equal(hasPermission(["employee"],"registry:write"),false);
  assert.equal(hasPermission(["owner"],"registry:write"),true);
  assert.equal(hasPermission(["admin"],"registry:read"),false);
});

test("staff labels and states do not expose internal role codes or mislabel the protected identity",()=>{
  assert.equal(staffRoleLabel("owner"),"Собственик");
  assert.equal(staffRoleLabel("clerk"),"Деловодител");
  assert.equal(staffRoleLabel("employee"),"Служител");
  assert.equal(staffRoleLabel("unknown"),"Неизвестна роля");
  assert.equal(staffStatus({disabled_at:null,is_system_admin:true,roles:[]}),"Активен");
  assert.equal(staffStatus({disabled_at:null,is_system_admin:false,roles:[]}),"Без предоставени права");
  assert.equal(staffStatus({disabled_at:"2026-12-17",is_system_admin:false,roles:["employee"]}),"Достъпът е спрян");
  assert.equal(invitationStatus("sent","2026-12-17T00:00:00Z",Date.parse("2026-12-18T00:00:00Z")),"Изтекла");
  assert.equal(invitationStatus("sent","2026-12-17T00:00:00Z",Date.parse("2026-12-16T00:00:00Z")),"Изпратена");
});

test("activity distinguishes disabled statistics from measured zero and rejects invalid counters",()=>{
  const counts={staffTotal:5,staffOnline:2,visitorsOnline:0,visitorsToday:0};
  assert.deepEqual(parseActivitySummary(counts,true),counts);
  assert.deepEqual(parseActivitySummary(counts,false),{...counts,visitorsOnline:null,visitorsToday:null});
  assert.equal(parseActivitySummary({...counts,staffOnline:6},true),null);
  assert.equal(parseActivitySummary({...counts,visitorsOnline:-1},true),null);
  assert.equal(parseActivitySummary({...counts,visitorsToday:16385},true),null);
  assert.equal(parseActivitySummary({...counts,staffTotal:"5"},false),null);
});

test("staff page hides protected controls and obtains identity from a guarded server response",async()=>{
  const page=await file("src/app/admin/staff/page.tsx");
  const shell=await file("src/app/admin/admin-ui.tsx");
  const sql=await file("docs/database-review/20261217000700_adm_v3_register_activity.sql");
  assert.match(page,/requireStaffPage\("staff:manage"\)/);
  assert.match(page,/rpc\("admin_v3_staff_list"\)/);
  assert.match(page,/row\.is_system_admin \? <strong>Защитен профил<\/strong> :/);
  assert.doesNotMatch(page,/Профил UUID|TOTP MFA|RLS използва/);
  assert.match(sql,/private\.is_super_admin_identity\(p\.user_id\)/);
  assert.match(shell,/data\?\.is_super_admin === true && data\?\.technical_access === true && data\?\.aal2 === true/);
});

test("failed invitation delivery never redirects to sent and action guards remain intact",async()=>{
  const actions=await file("src/app/admin/actions.ts");
  const block=actions.slice(actions.indexOf("if (!invitationSent)"),actions.indexOf("const { error: markError }"));
  assert.match(block,/delivery_failed/);
  assert.doesNotMatch(block,/invite=sent/);
  assert.match(actions,/getStaffAccess\("staff:manage"\)/);
  assert.match(actions,/phase06_set_staff_role/);
  assert.match(actions,/phase06_set_staff_suspended/);
});

test("register and activity SQL are separate, additive and reject direct table writes",async()=>{
  const roles=await file("docs/database-review/20261217000600_adm_v3_roles.sql");
  const sql=await file("docs/database-review/20261217000700_adm_v3_register_activity.sql");
  const actions=await file("src/app/admin/workspace/register/actions.ts");
  assert.match(roles,/ADD VALUE IF NOT EXISTS 'clerk'/);
  assert.match(roles,/ADD VALUE IF NOT EXISTS 'employee'/);
  assert.match(sql,/REVOKE ALL ON TABLE private\.adm_v3_staff_presence, private\.adm_v3_visitor_presence, private\.adm_v3_register FROM PUBLIC,anon,authenticated,service_role/);
  assert.match(sql,/WHERE v_manage OR r\.assigned_to=auth\.uid\(\)/);
  assert.match(sql,/WHERE id=p_id AND version=p_version/);
  assert.match(sql,/private\.has_role\('owner'\) OR private\.has_role\('clerk'\)/);
  assert.match(sql,/auth\.jwt\(\)->>'aal'/);
  assert.match(sql,/INSERT INTO private\.audit_events/);
  assert.match(actions,/requireStaffPage\("registry:write"\)/);
  assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION private\.has_role|ALTER TABLE (?:auth|public|storage)\./);
});

test("activity routes enforce owner read, verified staff heartbeat and opt-in bounded visitor writes",async()=>{
  const summary=await file("src/app/api/admin/activity/summary/route.ts");
  const touch=await file("src/app/api/admin/activity/touch/route.ts");
  const visitor=await file("src/app/api/public-visitor-activity/route.ts");
  const client=await file("src/components/site/visitor-presence.tsx");
  const layout=await file("src/app/[locale]/layout.tsx");
  const sql=await file("docs/database-review/20261217000700_adm_v3_register_activity.sql");
  assert.match(summary,/requireRequestAccess\("staff:manage"\)/);
  assert.match(touch,/requireRequestAccess\("presence:touch"\)/);
  assert.match(visitor,/STAIGER_VISITOR_ACTIVITY !== "1"/);
  assert.match(visitor,/size>36/);
  assert.match(visitor,/getSiteOrigin\(\)/);
  assert.match(visitor,/p_bucket:bucket/);
  assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.admin_v3_visitor_heartbeat\(integer\) TO service_role/);
  assert.match(client,/choice!=="yes"/);
  assert.match(client,/document\.visibilityState!=="visible"/);
  assert.match(client,/credentials:"omit"/);
  assert.match(layout,/STAIGER_VISITOR_ACTIVITY === "1"/);
});
