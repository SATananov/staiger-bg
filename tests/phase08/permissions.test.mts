import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canPerformAdminOperation, hasPermission } from "../../src/lib/admin/permissions.ts";

const permissions = ["admin:read", "content:draft", "content:publish", "media:manage", "staff:manage", "documents:owner"] as const;

test("Owner inherits every current Administrator and Editor permission", () => {
  for (const permission of permissions) assert.equal(hasPermission(["owner"], permission), true, permission);
  for (const permission of ["admin:read", "content:draft", "content:publish", "media:manage"] as const) {
    assert.equal(hasPermission(["admin"], permission), true, permission);
  }
  assert.equal(hasPermission(["editor"], "content:draft"), true);
  assert.equal(hasPermission(["editor"], "content:publish"), false);
});

test("business permissions require verified AAL2", () => {
  assert.equal(canPerformAdminOperation(["owner"], "aal1", "content:publish"), false);
  assert.equal(canPerformAdminOperation(["owner"], "aal2", "content:publish"), true);
});

test("Phase 08.1 migration binds serial and initial publication to Owner", async () => {
  const sql = await readFile(new URL("../../supabase/migrations/20261211000100_phase081_machine_dossier.sql", import.meta.url), "utf8");
  const corrections = await readFile(new URL("../../supabase/migrations/20261211000200_phase081_review_corrections.sql", import.meta.url), "utf8");
  const versioning = await readFile(new URL("../../supabase/migrations/20261211000300_phase081_authorized_dml_versions.sql", import.meta.url), "utf8");
  const core = await readFile(new URL("../../supabase/migrations/20261210000100_phase04_core.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE TABLE private\.machine_confidential_details/);
  assert.ok(sql.indexOf("INSERT INTO private.machine_confidential_details(machine_id, serial_number)") < sql.indexOf("ALTER TABLE public.machines DROP COLUMN serial_number"));
  assert.match(sql, /ALTER TABLE public\.machines DROP COLUMN serial_number/);
  assert.doesNotMatch(sql, /length\(trim\(serial_number\)\)/);
  assert.match(sql, /initial publication requires approved content and Owner with verified MFA/);
  assert.match(sql, /NEW\.identity_state IS DISTINCT FROM OLD\.identity_state/);
  assert.match(sql, /to_jsonb\(NEW\)->'machine_id' IS DISTINCT FROM to_jsonb\(OLD\)->'machine_id'/);
  assert.match(sql, /to_jsonb\(NEW\)->'listing_id' IS DISTINCT FROM to_jsonb\(OLD\)->'listing_id'/);
  for (const operation of ["phase081_archive_machine", "phase081_restore_machine"]) {
    const body = sql.slice(sql.indexOf(`FUNCTION public.${operation}`), sql.indexOf("END $$;", sql.indexOf(`FUNCTION public.${operation}`)));
    assert.match(body, /NOT private\.has_role\('owner'\)/, operation);
    assert.doesNotMatch(body, /private\.has_role\('admin'\)/, operation);
  }
  assert.match(sql, /private\.phase081_validate_confirmed_serial/);
  assert.match(sql, /p_expected_version/);
  assert.match(sql, /ON CONFLICT ON CONSTRAINT machine_translations_machine_id_locale_key/);
  assert.match(sql, /ON CONFLICT ON CONSTRAINT listings_machine_id_kind_key/);
  assert.match(sql, /row_version=m\.row_version\+1/);
  assert.match(sql, /ALTER TABLE public\.listing_translations\s+ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now\(\)/);
  assert.match(core, /UNIQUE\(machine_id,kind\)/);

  assert.match(corrections, /REVOKE INSERT, UPDATE, DELETE ON public\.machines/);
  assert.match(corrections, /REVOKE DELETE ON public\.machine_specifications, public\.machine_media, public\.listing_documents/);
  assert.match(corrections, /v_serial_action := COALESCE\(p_dossier->>'serial_action','unchanged'\)/);
  assert.match(corrections, /CASE WHEN v_serial_action='clear' THEN NULL ELSE p_dossier->>'serial_number' END/);
  assert.match(corrections, /RETURN QUERY SELECT v_machine_id,m\.row_version/);
  assert.match(corrections, /phase081_bump_machine_version/);
  assert.match(corrections, /Administrator or Owner required for prices and availability/);
  assert.match(corrections, /commercial_action/);
  assert.match(corrections, /phase081_attach_media/);
  assert.match(corrections, /phase081_set_main_image/);
  assert.match(corrections, /REVOKE ALL ON FUNCTION public\.phase06_set_machine_main_image/);
  assert.match(versioning, /GRANT INSERT, UPDATE ON public\.machines, public\.machine_translations/);
  assert.match(versioning, /phase081_require_next_row_version/);
  assert.match(versioning, /Owner with verified MFA required for archive or restore/);
  assert.match(versioning, /offering deletion is not available in the dossier workflow/);
});

test("archive and restore actions fail closed for non-Owners", async () => {
  const actions = await readFile(new URL("../../src/app/admin/workspace/machines/actions.ts", import.meta.url), "utf8");
  assert.match(actions, /if \(!access\.context\.roles\.includes\("owner"\)\) redirect\("\/admin\/denied"\)/);
});

test("Owner serial writes are explicit, exact, and safe when reads fail", async () => {
  const actions = await readFile(new URL("../../src/app/admin/workspace/machines/actions.ts", import.meta.url), "utf8");
  const detail = await readFile(new URL("../../src/app/admin/workspace/machines/[machineId]/page.tsx", import.meta.url), "utf8");
  assert.match(actions, /serial_action: serialMode === "replace" \? "set" : serialMode === "clear" \? "clear" : "unchanged"/);
  assert.match(actions, /form\.get\("serialNumber"\) as string \?\? ""/);
  assert.doesNotMatch(actions, /clean\(form\.get\("serialNumber"\)/);
  assert.match(detail, /confidentialSerial\?\.error \? <StatePanel state="unavailable">/);
  assert.match(detail, /confidentialSerial\?\.data === null/);
  assert.match(detail, /confidentialSerial\?\.data === ""/);
  assert.match(detail, /name="serialAction" defaultValue="unchanged"/);
  assert.match(detail, /name="serialNumber" defaultValue=\{confidentialSerial\?\.error \? ""/);
});

test("machine and offering mutations use a controlled draft workflow", async () => {
  const actions = await readFile(new URL("../../src/app/admin/workspace/machines/actions.ts", import.meta.url), "utf8");
  const detail = await readFile(new URL("../../src/app/admin/workspace/machines/[machineId]/page.tsx", import.meta.url), "utf8");
  assert.match(detail, /name=\{`\$\{kind\}Enabled`\} value="on" defaultChecked=\{Boolean\(existing\)\} disabled=\{editorLocked\}/);
  assert.match(detail, /Премахването на отметката не изтрива съществуваща оферта/);
  assert.match(actions, /phase081_save_machine_dossier/);
  assert.match(actions, /phase081_attach_media/);
  assert.match(detail, /staff\.roles\.some\(\(role\) => role === "owner" \|\| role === "admin"\)/);
  assert.match(detail, /Обнови цената и наличността/);
  assert.match(detail, /editorLocked/);
  assert.match(detail, /Защитените търговски стойности не могат да се редактират от редактор/);
  assert.match(detail, /feedback=\{saved_media\}/);
  assert.match(detail, /Основните данни за редакция не са достъпни/);
});

test("Editor machine edits preserve protected identity and condition values", async () => {
  const migration = await readFile(new URL("../../supabase/migrations/20261211000400_phase081_editor_preserve_machine_values.sql", import.meta.url), "utf8");
  const detail = await readFile(new URL("../../src/app/admin/workspace/machines/[machineId]/page.tsx", import.meta.url), "utf8");
  assert.match(migration, /NEW\.condition := OLD\.condition/);
  assert.match(migration, /CREATE TRIGGER phase081_00_preserve_editor_machine_values/);
  assert.match(migration, /NEW\.manufacturer_id := OLD\.manufacturer_id/);
  assert.match(migration, /NEW\.identity_state := OLD\.identity_state/);
  assert.match(detail, /canEditMachineIdentity \? <>/);
  assert.match(detail, /Инвентарен номер, категория, производител и модел се управляват от Owner или Administrator/);
});
