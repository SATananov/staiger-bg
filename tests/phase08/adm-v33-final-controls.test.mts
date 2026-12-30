import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {parseCompanyV33,validCompanyIdentifiers} from "../../src/lib/admin/company-v33-model.ts";
import {parseActivitySummary} from "../../src/lib/admin/activity-model.ts";
const file=(path:string)=>readFile(new URL("../../"+path,import.meta.url),"utf8");
const profile={companyName:"Тест",address:"",email:"",phone:"",website:"",version:2,eik:"123456789",vatNumber:"BG123456789",representative:"Тест",logoBase64:null};
test("company identifiers allow optional Bulgarian-format IDs, reject arbitrary strings",()=>{
 assert.equal(validCompanyIdentifiers("",""),true);
 assert.equal(validCompanyIdentifiers("123456789","BG123456789"),true);
 assert.equal(validCompanyIdentifiers("1234567890123","BG1234567890"),true);
 assert.equal(validCompanyIdentifiers("12345678","BG123456789"),false);
 assert.equal(validCompanyIdentifiers("123456789","not a VAT number"),false);
});
test("company response preserves base data and validates new bounded logo",()=>{
 assert.deepEqual(parseCompanyV33(profile),profile);
 assert.equal(parseCompanyV33({...profile,representative:null}),null);
 assert.equal(parseCompanyV33({...profile,logoBase64:"<svg>"}),null);
 assert.equal(parseCompanyV33({...profile,logoBase64:"A".repeat(240004)}),null);
 assert.equal(parseCompanyV33({...profile,logoBase64:"UklGRgAAAABXRUJQ"} )?.logoBase64,"UklGRgAAAABXRUJQ");
});
test("client selection uses localized controls and bounded local normalization before explicit form submission",async()=>{
 const picker=await file("src/app/admin/ui/normalized-image-form.tsx");
 assert.match(picker,/15\*1024\*1024/);
 assert.match(picker,/bitmap.width\*bitmap.height>maxPixels/);
 assert.match(picker,/bitmap.close\(\)/);
 assert.match(picker,/canvas.toBlob/);
 assert.match(picker,/new DataTransfer\(\)/);
 assert.match(picker,/name="image" hidden/);
 assert.match(picker,/disabled=\{!preview\|\|busy\}/);
 assert.doesNotMatch(picker,/fetch\(/);
});
test("profile rendering suppresses duplicate email and still suppresses main administrator permissions",async()=>{
 const dossier=await file("src/app/admin/profile/dossier.tsx");
 assert.match(dossier,/row.email!==name/);
 assert.match(dossier,/tab==="rights"&&!row.is_system_admin/);
 assert.match(dossier,/admin_v33_dossier_history/);
 const panel=await file("src/app/admin/staff/rights-panel.tsx");
 assert.match(panel,/Разрешено/);
 assert.match(panel,/Забранено/);
 assert.match(dossier,/AccessBadge/);
});
test("expanded company settings remain private and versioned, no new direct privileges",async()=>{
 const sql=await file("docs/database-review/20261217001000_adm_v33_final_controls.sql");
 assert.match(sql,/ALTER TABLE private.adm_v32_company_settings/);
 assert.match(sql,/ADD COLUMN logo_base64/);
 assert.match(sql,/REVOKE ALL ON TABLE private.adm_v32_company_settings FROM PUBLIC,anon,authenticated,service_role/);
 assert.match(sql,/coalesce\(auth.jwt\(\)->>'aal',''\)<>'aal2' OR NOT private.has_role\('owner'\)/);
 assert.match(sql,/v_version<>p_expected_version/);
 assert.match(sql,/octet_length\(v_bytes\) NOT BETWEEN 16 AND 180000/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public.admin_v33_dossier_history/);
 assert.doesNotMatch(sql,/UPDATE private.user_roles|UPDATE auth.users|UPDATE private.super_admin_identity|DISABLE ROW LEVEL SECURITY/);
});
test("role descriptions are allowlisted from before/after fields, not raw audit data or protected role lists",async()=>{
 const sql=await file("docs/database-review/20261217001000_adm_v33_final_controls.sql");
 assert.match(sql,/jsonb_typeof\(p_roles\) IS DISTINCT FROM 'array'/);
 assert.match(sql,/v_count<>v_known THEN RETURN NULL/);
 assert.match(sql,/a.entity_id=p_target\s+AND NOT private.is_super_admin_identity\(p_target\)/);
 assert.match(sql,/private.adm_v33_role_labels\(a.metadata->'before'\)/);
 assert.match(sql,/private.adm_v33_role_labels\(a.metadata->'after'\)/);
 assert.match(sql,/REVOKE ALL ON FUNCTION private.adm_v33_role_labels\(jsonb\) FROM PUBLIC,anon,authenticated,service_role/);
});
test("company and logo actions require staff management and normalize on server again",async()=>{
 const actions=await file("src/app/admin/workspace/settings/actions.ts"),logo=await file("src/app/admin/workspace/settings/logo-actions.ts");
 assert.match(actions,/requireStaffPage\("staff:manage"\)/);
 assert.match(logo,/requireStaffPage\("staff:manage"\)/);
 assert.match(logo,/input.size>700000/);
 assert.match(logo,/limitInputPixels:16000000/);
 assert.match(logo,/resize\(600,240/);
 assert.match(logo,/p_expected_version:Number\(version\)/);
 assert.match(actions,/validCompanyIdentifiers/);
});
test("live statistics remain owner-scoped, consent-gated, visible-tab only and cancel polling",async()=>{
 const page=await file("src/app/admin/workspace/settings/page.tsx"),live=await file("src/app/admin/workspace/settings/live-activity.tsx"),route=await file("src/app/api/admin/activity/summary/route.ts"),visitor=await file("src/components/site/visitor-presence.tsx");
 assert.match(page,/tab==="activity"&&manage/);
 assert.match(page,/STAIGER_VISITOR_ACTIVITY==="1"/);
 assert.match(live,/document.visibilityState!=="visible"/);
 assert.match(live,/setInterval\(refresh,60000\)/);
 assert.match(live,/controller.abort\(\)/);
 assert.match(route,/requireRequestAccess\("staff:manage"\)/);
 assert.match(visitor,/choice!=="yes"/);
 assert.deepEqual(parseActivitySummary({staffTotal:2,staffOnline:1,visitorsOnline:0,visitorsToday:0},false),{staffTotal:2,staffOnline:1,visitorsOnline:null,visitorsToday:null});
});
