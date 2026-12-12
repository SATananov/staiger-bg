import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = await readFile(new URL("../../supabase/migrations/20261211000500_phase082_categories_dynamic_specifications.sql", import.meta.url), "utf8");
const categoryActions = await readFile(new URL("../../src/app/admin/workspace/categories/actions.ts", import.meta.url), "utf8");
const categoryPage = await readFile(new URL("../../src/app/admin/workspace/categories/page.tsx", import.meta.url), "utf8");
const dossierAction = await readFile(new URL("../../src/app/admin/workspace/machines/actions.ts", import.meta.url), "utf8");
const specForm = await readFile(new URL("../../src/app/admin/workspace/machines/specification-form.tsx", import.meta.url), "utf8");
const dossierPage = await readFile(new URL("../../src/app/admin/workspace/machines/[machineId]/page.tsx", import.meta.url), "utf8");

test("Phase 08.2 extends the Phase 04 category and typed-value structures", () => {
  assert.match(migration, /ALTER TABLE public\.categories\s+ADD COLUMN is_active/);
  assert.match(migration, /ALTER TABLE public\.specification_definitions/);
  assert.match(migration, /value_kind IN \('text','integer','decimal','boolean','enum','dimensions'\)/);
  assert.match(migration, /allowed_values text\[\]/);
  assert.match(migration, /allowed_units text\[\]/);
  assert.match(migration, /raw_value text/);
  assert.match(migration, /dimensions_value jsonb/);
  assert.doesNotMatch(migration, /CREATE TABLE public\.(categories|specification_definitions|machine_specifications)/);
});

test("global category and definition writes require Owner or Administrator at AAL2", () => {
  for (const table of ["categories", "category_translations", "specification_definitions", "specification_definition_translations"]) {
    assert.match(migration, new RegExp(`phase082_.* ON public\\.${table} FOR ALL TO authenticated`));
  }
  assert.match(migration, /COALESCE\(auth\.jwt\(\)->>'aal','aal1'\)='aal2'/);
  assert.match(migration, /private\.has_role\('owner'\) OR private\.has_role\('admin'\)/);
  assert.match(migration, /IF auth\.uid\(\) IS NULL OR COALESCE\(auth\.jwt\(\)->>'aal','aal1'\)<>'aal2'/);
  assert.match(categoryActions, /role === "owner" \|\| role === "admin"/);
  assert.match(categoryPage, /\["en-GB", "English"\]/);
  assert.match(categoryPage, /\["el-GR", "Ελληνικά"\]/);
  assert.match(categoryPage, /\["sr-Latn-RS", "Srpski"\]/);
});

test("typed values, permitted units, dimensions, and category changes are database guarded", () => {
  assert.match(migration, /specification value type does not match definition/);
  assert.match(migration, /unit is not allowed for specification/);
  assert.match(migration, /enumerated value is not permitted/);
  assert.match(migration, /dimension components require numeric value and unit/);
  assert.match(migration, /category change blocked while specifications exist/);
  assert.match(migration, /phase082_machine_specification_completeness/);
});

test("draft specification saves are AAL2 checked and tied to aggregate version and revisions", () => {
  assert.match(migration, /phase082_save_machine_specifications\(\s*p_machine_id uuid,p_expected_version bigint,p_values jsonb/);
  assert.match(migration, /stale machine dossier version/);
  assert.match(migration, /phase081_spec_version/);
  assert.match(migration, /CREATE TRIGGER phase082_machine_specification_audit/);
  assert.match(migration, /CREATE TRIGGER phase082_specification_definition_audit/);
  assert.match(migration, /private\.content_revisions/);
  assert.match(dossierAction, /phase082_save_machine_specifications/);
  assert.match(dossierAction, /if \(!access\.ok\) redirect/);
});

test("dossier exposes category-driven typed fields and blank inputs preserve existing values", () => {
  assert.match(dossierPage, /MachineSpecificationsForm/);
  for (const kind of ["text", "integer", "decimal", "boolean", "enum", "dimensions"]) assert.match(specForm, new RegExp(`definition\.value_kind === "${kind}"`));
  assert.match(specForm, /Празните полета запазват текущите стойности/);
  assert.match(migration, /Blank form fields preserve any existing source or normalized value/);
  assert.match(migration, /dimensions_value=COALESCE\(public\.machine_specifications\.dimensions_value/);
});