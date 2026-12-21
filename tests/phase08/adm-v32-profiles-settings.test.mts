import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {parsePreferences,readPreferencesCookie,formatAdminDate,DEFAULT_PREFERENCES} from "../../src/lib/admin/preferences-model.ts";
import {parseDossier,effectivePermission,parseCompany,UUID} from "../../src/lib/admin/dossier-model.ts";
const file=(path:string)=>readFile(new URL("../../"+path,import.meta.url),"utf8");
const id="f1a01d01-0001-4000-8000-000000000001";
const profile={userId:id,email:"test@example.test",displayName:"Тест",systemAdmin:false,disabledAt:null,online:true,roles:["employee"],restricted:false,fullName:"Тест",jobTitle:"Служител",workPhone:"",profileVersion:1,avatarBase64:null,avatarVersion:0,createdAt:"2026-12-17T10:00:00Z",lastSignInAt:null,emailConfirmed:true,verifiedMfa:true};

test("browser preferences have safe defaults and allowlisted choices",()=>{
 assert.deepEqual(readPreferencesCookie("not json"),DEFAULT_PREFERENCES);
 assert.deepEqual(parsePreferences({density:"compact",pageSize:50,reminders:false,dateFormat:"short"}),{density:"compact",pageSize:50,reminders:false,dateFormat:"short"});
 assert.deepEqual(parsePreferences({density:"bad",pageSize:500,reminders:"false",dateFormat:"bad"}),DEFAULT_PREFERENCES);
 assert.equal(formatAdminDate(null,DEFAULT_PREFERENCES),"Няма данни");
 assert.match(formatAdminDate("2026-12-17T10:00:00Z",DEFAULT_PREFERENCES),/12:00/);
});
test("protected profile never exposes role matrix or restricted details",()=>{
 assert.equal(UUID.test(id),true);
 assert.equal(parseDossier(profile,"wrong"),null);
 assert.deepEqual(parseDossier({...profile,systemAdmin:true,roles:["owner"],restricted:true},id)?.row.roles,[]);
 const restricted=parseDossier({...profile,systemAdmin:true,roles:["owner"],restricted:true},id);
 assert.equal(restricted?.details,null);assert.equal(restricted?.avatar,null);assert.equal(restricted?.lastSignInAt,null);
 assert.deepEqual(parseDossier({...profile,systemAdmin:true,roles:["owner"]},id)?.row.roles,[]);
 assert.equal(parseDossier({...profile,roles:["unknown"]},id),null);
});
test("effective permissions reflect role union, stopped accounts and assigned-only employee access",()=>{
 assert.equal(effectivePermission(["employee"],"registry:read",false),"Само възложени");
 assert.equal(effectivePermission(["employee","clerk"],"registry:read",false),"Да");
 assert.equal(effectivePermission(["admin"],"staff:manage",false),"Не");
 assert.equal(effectivePermission(["owner"],"staff:manage",true),"Не");
});
test("company data is validated before rendering",()=>{
 assert.equal(parseCompany({companyName:"Тест"}),null);
 assert.deepEqual(parseCompany({companyName:"",address:"",email:"",phone:"",website:"",version:0}),{companyName:"",address:"",email:"",phone:"",website:"",version:0});
});
test("dossier SQL is scoped to verified staff, protected identity and guarded versioned changes",async()=>{
 const sql=await file("docs/database-review/20261217000900_adm_v32_profiles_settings.sql");
 assert.match(sql,/coalesce\(auth.jwt\(\)->>'aal',''\)<>'aal2'/);
 assert.match(sql,/p_target IS DISTINCT FROM auth.uid\(\) AND NOT private.has_role\('owner'\)/);
 assert.match(sql,/IF v_protected AND NOT v_self THEN RETURN v_row/);
 assert.match(sql,/CASE WHEN v_protected THEN '\[\]'::jsonb/);
 assert.match(sql,/private.is_super_admin_identity\(p_target\)/);
 assert.match(sql,/v_version<>p_expected_version/);
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/TO authenticated;/);
 assert.doesNotMatch(sql,/UPDATE private\.super_admin_identity|DELETE FROM private\.user_roles|UPDATE auth\.users/);
});
test("profile routes require authenticated verified staff and expose only business permissions",async()=>{
 const own=await file("src/app/admin/profile/page.tsx"),other=await file("src/app/admin/staff/[userId]/page.tsx"),view=await file("src/app/admin/profile/dossier.tsx");
 assert.match(own,/requireStaffPage\("presence:touch"\)/);
 assert.match(other,/requireStaffPage\("staff:manage"\)/);
 assert.match(view,/tab==="rights"&&!row.is_system_admin/);
 assert.match(view,/tab==="history"&&!restricted/);
 assert.match(view,/returnToDossier/);
 assert.doesNotMatch(view,/JSON\.stringify|mfa_factors|metadata/);
});
test("avatar is bounded, normalized and permission checked before processing",async()=>{
 const actions=await file("src/app/admin/profile/avatar-actions.ts");
 assert.match(actions,/requireStaffPage\(self\?"presence:touch":"staff:manage"\)/);
 assert.match(actions,/input.size>700000/);
 assert.match(actions,/limitInputPixels:16000000/);
 assert.match(actions,/resize\(256,256/);
 assert.match(actions,/\.webp\(/);
 assert.match(actions,/p_expected_version:Number\(version\)/);
});
test("settings are functional, role-scoped and leave public site unchanged",async()=>{
 const page=await file("src/app/admin/workspace/settings/page.tsx"),actions=await file("src/app/admin/workspace/settings/actions.ts"),shell=await file("src/app/admin/admin-shell-client.tsx"),staff=await file("src/app/admin/staff/page.tsx");
 assert.match(page,/tab==="company"&&manage/);
 assert.match(actions,/requireStaffPage\("staff:manage"\)/);
 assert.match(actions,/httpOnly:true/);
 assert.match(shell,/preferences.density==="compact"/);
 assert.match(shell,/<HeaderTools[^>]*reminders=\{preferences.reminders\}/);
 assert.match(staff,/PAGE_SIZE=preferences.pageSize/);
 assert.match(page,/Записването не променя публичния сайт/);
});
