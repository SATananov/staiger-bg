import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const root=new URL("../../",import.meta.url);
const read=(path:string)=>readFileSync(new URL(path,root),"utf8");
test("trusted extraction result boundary is enforced in migration and processing route",()=>{
 const sql=read("supabase/migrations/20261212000800_phase086_foundation_corrections.sql");
 const route=read("src/app/api/admin/intelligence/[runId]/process/route.ts");
 assert.ok(sql.includes("auth.jwt()->>'role'") && sql.includes("<>'service_role'"));
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.phase086_complete_extraction[\s\S]*FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.phase086_complete_extraction[\s\S]*TO service_role/);
 assert.match(sql,/r\.source_sha256/);assert.match(sql,/invalid extracted line evidence/);assert.match(sql,/duplicate extracted line id/);
 assert.match(route,/createSupabaseServiceClient\(\)/);assert.match(route,/service\.rpc\("phase086_complete_extraction"/);assert.match(route,/service\.rpc\("phase086_fail_extraction"/);assert.match(route,/status:"status_unknown"/);
});
test("candidate review snapshots the final proposal and requires renewed review after changes",()=>{
 const sql=read("supabase/migrations/20261212000800_phase086_foundation_corrections.sql");
 for(const field of ["reviewed_machine_row_version","reviewed_proposed_value","reviewed_comparison","reviewed_definition_snapshot","reviewed_by","reviewed_at"])assert.match(sql,new RegExp(`ADD COLUMN IF NOT EXISTS ${field}`));
 assert.match(sql,/SET proposed_value=newval WHERE id=p_candidate/);assert.match(sql,/c\.proposed_value IS DISTINCT FROM c\.reviewed_proposed_value/);assert.match(sql,/m\.row_version<>c\.reviewed_machine_row_version/);assert.match(sql,/to_jsonb\(d\) IS DISTINCT FROM c\.reviewed_definition_snapshot/);
});
test("candidate creation reuses specification validation and document applicability",()=>{
 const sql=read("supabase/migrations/20261212000800_phase086_foundation_corrections.sql");
 assert.match(sql,/phase082_save_machine_specifications/);assert.match(sql,/technical_document_categories/);assert.match(sql,/validation_state='unresolved'/);assert.match(sql,/validation_state='valid'/);
});
test("document version history and authorized recovery controls are rendered",()=>{
 const page=read("src/app/admin/workspace/documents/[familyId]/page.tsx");const control=read("src/app/admin/workspace/documents/extraction-history-controls.tsx");const recovery=read("src/app/api/admin/intelligence/reconcile/route.ts");
 assert.match(page,/document_extraction_runs/);assert.match(page,/История на извличанията/);assert.match(page,/Отвори доказателствата/);assert.match(page,/run\.status/);
 assert.match(control,/phase086_reconcile_stale_extractions|intelligence\/reconcile/);assert.match(recovery,/phase086_reconcile_stale_extractions/);
});
test("typed selectors and dimension controls do not require JSON entry",()=>{const workspace=read("src/app/admin/workspace/intelligence/[runId]/workspace.tsx");const selector=read("src/app/api/admin/intelligence/selectors/route.ts");assert.match(workspace,/TypedProposalEditor/);assert.match(workspace,/Компонент/);assert.doesNotMatch(workspace,/Коригиран типизиран JSON|Компоненти в JSON/);assert.match(workspace,/Показани/);assert.match(selector,/range\(offset,offset\+24\)/);});
test("correction migration is forward-only and OCR remains uninstalled",()=>{
 const sql=read("supabase/migrations/20261212000800_phase086_foundation_corrections.sql");const pkg=read("package.json");
 assert.match(sql,/BEGIN;/);assert.match(sql,/COMMIT;/);assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM/);
 assert.doesNotMatch(pkg,/tesseract|tessdata|mammoth|exceljs/i);
});



