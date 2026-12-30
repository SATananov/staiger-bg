import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { eligibleRoles,resultingRoles,invitationState,matrixCell,filterStaff,readPage,ROLE_MATRIX,type StaffRow } from "../../src/lib/admin/staff-workspace.ts";
import { STAFF_ROLE_OPTIONS } from "../../src/lib/admin/staff-display.ts";
const file=(path:string)=>readFile(new URL("../../"+path,import.meta.url),"utf8");

test("role operations are distinct, no default role or no-op choice",()=>{
 assert.deepEqual(resultingRoles(["owner","admin"],"replace","admin"),["admin"]);
 assert.deepEqual(resultingRoles(["owner"],"add","admin"),["owner","admin"]);
 assert.deepEqual(resultingRoles(["owner","admin"],"remove","owner"),["admin"]);
 assert.deepEqual(eligibleRoles(["owner","admin"],"remove"),["admin","owner"]);
 assert.ok(!eligibleRoles(["admin"],"replace").includes("admin"));
 assert.ok(!eligibleRoles(["admin"],"add").includes("admin"));
 assert.ok(!eligibleRoles(["admin"],"remove").includes("employee"));
});
test("role matrix only has business roles and derives effective declared permissions",()=>{
 assert.equal(STAFF_ROLE_OPTIONS.length,5);
 assert.equal(STAFF_ROLE_OPTIONS.some(r=>r.label.includes("Главен")),false);
 assert.equal(matrixCell("employee","registry:read"),"Само възложени");
 assert.equal(matrixCell("employee","staff:manage"),"—");
 assert.equal(matrixCell("clerk","registry:write"),"Да");
 assert.equal(matrixCell("admin","staff:manage"),"—");
 assert.equal(matrixCell("owner","staff:manage"),"Да");
 assert.ok(ROLE_MATRIX.length>0);
});
test("staff filtering separates active, online, stopped and unassigned; does not expose protected business roles",()=>{
 const row:StaffRow={user_id:"1",email:"a@example.test",display_name:"Тест",roles:["owner"],disabled_at:null,is_system_admin:true,online:true};
 const rows:StaffRow[]=[row,{...row,user_id:"2",email:"b@example.test",display_name:"Служител",roles:["employee"],is_system_admin:false,online:false},{...row,user_id:"3",is_system_admin:false,online:false,disabled_at:"2026-01-01"},{...row,user_id:"4",roles:[],is_system_admin:false,online:false}];
 const details=new Map();
 assert.deepEqual(filterStaff(rows,details,"","owner","").map(r=>r.user_id),["3"]);
 assert.deepEqual(filterStaff(rows,details,"","", "active").map(r=>r.user_id),["1","2"]);
 assert.deepEqual(filterStaff(rows,details,"","", "online").map(r=>r.user_id),["1"]);
 assert.deepEqual(filterStaff(rows,details,"","", "suspended").map(r=>r.user_id),["3"]);
 assert.deepEqual(filterStaff(rows,details,"","", "unassigned").map(r=>r.user_id),["4"]);
 assert.deepEqual(filterStaff(rows,details,"служител","","").map(r=>r.user_id),["2"]);
 assert.equal(readPage("500000"),10000);
 assert.equal(readPage("-1"),1);
});
test("accepted and cancelled invitations retain their terminal state after expiry",()=>{
 const expiry="2026-01-01T00:00:00Z",now=Date.parse("2026-01-02");
 assert.equal(invitationState({status:"accepted",expires_at:expiry},now),"accepted");
 assert.equal(invitationState({status:"cancelled",expires_at:expiry},now),"cancelled");
 assert.equal(invitationState({status:"sent",expires_at:expiry},now),"expired");
 assert.equal(invitationState({status:"preparing",expires_at:"2026-01-03T00:00:00Z"},now),"preparing");
});
test("atomic role and suspension operations retain authenticated system identity check and stale-state guards",async()=>{
 const sql=await file("docs/database-review/20261217000800_adm_v31_staff_ux.sql");
 const actions=await file("src/app/admin/staff/workspace-actions.ts");
 assert.match(sql,/LOCK TABLE private\.profiles,private\.user_roles IN SHARE ROW EXCLUSIVE MODE/);
 assert.match(sql,/NOT private\.has_role\('owner'\) OR private\.is_super_admin_identity\(p_user_id\)/);
 assert.match(sql,/v_system := private\.is_super_admin\(\)/);
 assert.match(sql,/AND NOT v_system AND NOT EXISTS/);
 assert.match(sql,/AND NOT private\.is_super_admin\(\) AND NOT EXISTS/);
 assert.match(sql,/v_before IS DISTINCT FROM v_expected OR v_disabled IS DISTINCT FROM p_expected_disabled/);
 assert.match(sql,/DELETE FROM private\.user_roles r WHERE r\.user_id=p_user_id AND NOT \(r\.role=ANY\(v_after\)\)/);
 assert.match(sql,/INSERT INTO private\.audit_events/);
 assert.doesNotMatch(sql,/CREATE OR REPLACE FUNCTION private\.is_super_admin|UPDATE private\.super_admin_identity|DELETE FROM private\.super_admin_identity/);
 assert.match(actions,/requireStaffPage\("staff:manage"\)/);
 assert.match(actions,/p_expected_roles:before\.roles/);
});
test("compact staff screen has separate tabs, scoped protected controls and deliberate confirmation with no automatic employee selection",async()=>{
 const page=await file("src/app/admin/staff/page.tsx"),dialogs=await file("src/app/admin/staff/staff-dialogs.tsx");
 const roles=await file("src/app/admin/staff/role-dialog.tsx");
 assert.match(page,/row\.is_system_admin \? <strong>Защитен профил<\/strong> : <div/);
 assert.match(page,/tab==="roles"/);
 assert.match(page,/STAFF_ROLE_OPTIONS\.map/);
 assert.match(page,/PAGE_SIZE=preferences.pageSize/);
 assert.match(roles,/useState<StaffRole \| "">\(""/);
 assert.match(roles,/Изберете роля/);
 assert.match(roles,/След промяната/);
 assert.match(roles,/name="expectedRoles"/);
 assert.match(roles,/name="expectedDisabled"/);
 const actions=await file("src/app/admin/staff/workspace-actions.ts");
 assert.match(actions,/requireStaffPage\("staff:manage"\)/);
 assert.match(actions,/p_expected_roles:before.roles/);
});

test("profile and journal only expose authorized, bounded data and never raw audit metadata",async()=>{
 const sql=await file("docs/database-review/20261217000800_adm_v31_staff_ux.sql");
 const audit=await file("src/app/admin/audit/page.tsx");
 assert.match(sql,/REVOKE ALL ON TABLE private\.adm_v31_profile_details FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/p_user_id IS DISTINCT FROM auth\.uid\(\) AND NOT private\.has_role\('owner'\)/);
 assert.match(sql,/p_version|p_expected_version/);
 assert.match(sql,/RETURNS TABLE\(event_id bigint,occurred_at timestamptz,actor_label text,action_label text,target_label text\)/);
 assert.match(sql,/OFFSET p_offset LIMIT p_limit/);
 assert.match(audit,/requireStaffPage\("staff:manage"\)/);
 assert.match(audit,/admin_v31_audit_list/);
 assert.doesNotMatch(audit,/JSON\.stringify|metadata/);
});

test("work reminders expose only aggregate authorized module counts and never treat unavailable as zero",async()=>{
 const {parseWorkSummary,summaryCount}=await import("../../src/lib/admin/work-summary.ts");
 assert.deepEqual(parseWorkSummary({pendingInvites:null,openDocuments:3}),{pendingInvites:null,openDocuments:3});
 assert.equal(summaryCount({pendingInvites:2,openDocuments:3}),5);
 assert.equal(parseWorkSummary({pendingInvites:0,openDocuments:"3"}),null);
 assert.equal(parseWorkSummary({pendingInvites:0,openDocuments:-1}),null);
 const sql=await file("docs/database-review/20261217000800_adm_v31_staff_ux.sql");
 const route=await file("src/app/api/admin/work-summary/route.ts");
 assert.match(sql,/IF private\.has_role\('owner'\) THEN/);
 assert.match(sql,/r\.status<>'completed' AND \(v_manage OR r\.assigned_to=auth\.uid\(\)\)/);
 assert.match(route,/requireRequestAccess\("presence:touch"\)/);
});
