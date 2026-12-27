import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(new URL("../../supabase/migrations/20261211000600_phase082_targeted_validation_feedback.sql", import.meta.url), "utf8");
const categorySpecsMigration = await readFile(new URL("../../supabase/migrations/20261211000500_phase082_categories_dynamic_specifications.sql", import.meta.url), "utf8");
const action = await readFile(new URL("../../src/app/admin/workspace/machines/actions.ts", import.meta.url), "utf8");
const form = await readFile(new URL("../../src/app/admin/workspace/machines/specification-form.tsx", import.meta.url), "utf8");
const page = await readFile(new URL("../../src/app/admin/workspace/machines/[machineId]/page.tsx", import.meta.url), "utf8");
const categories = await readFile(new URL("../../src/app/admin/workspace/categories/page.tsx", import.meta.url), "utf8");

test("F082-01 compares only explicit compatible units against the declared base unit", () => {
  assert.match(migration, /phase082_approved_unit_conversions/);
  assert.match(migration, /phase082_convert_unit_value\(v_number,NEW\.value_unit,d\.unit_code\)/);
  assert.match(migration, /phase082_convert_unit_value\(v_part_number,part\.value->>'unit',d\.unit_code\)/);
  assert.match(migration, /explicit compatible conversion/);
  assert.match(migration, /numeric specification bounds require an explicit base unit/);
});

test("F082-02 partial dimensions are rejected and both blank controls preserve stored components", () => {
  assert.match(action, /if \(value === null && !unit\) return \[\]/);
  assert.match(action, /error=incomplete_dimension/);
  assert.match(migration, /each dimension component requires one numeric value and one explicit unit/);
  assert.match(categorySpecsMigration, /dimensions_value=COALESCE\(public\.machine_specifications\.dimensions_value,'\{\}'::jsonb\) \|\| EXCLUDED\.dimensions_value/);
  assert.match(form, /defaultValue=\{part\?\.unit \?\? ""\}/);
  assert.match(form, /Допустим диапазон в основна единица/);
  assert.doesNotMatch(form, /min=\{definition\.minimum_value/);
});

test("F082-03 dossier displays required, completed and missing specification completeness", () => {
  assert.match(page, /phase082_machine_specification_completeness/);
  assert.match(migration, /NULLIF\(btrim\(s\.text_value\),''\) IS NOT NULL/);
  assert.match(form, /Попълнени задължителни характеристики[\s\S]*?\{completeness\.completed_required_count\} \/ \{completeness\.required_count\}/);
  assert.match(form, /Липсващи[\s\S]*?\{completeness\.missing_required\.length\}/);
  assert.match(form, /Пълнотата на задължителните спецификации временно не е достъпна/);
  assert.match(form, /Промените се записват като чернова/);
});

test("F082-04 published category translation and description failures are accurately explained", () => {
  assert.match(migration, /published category translation or description requires the review workflow/);
  assert.match(categories, /не беше приложена\. Необходима е одобрена редакция/);
});
