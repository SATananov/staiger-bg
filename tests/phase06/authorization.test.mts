import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { canPerformAdminOperation, hasPermission, normalizeStaffRoles, safeAdminReturnPath } from "../../src/lib/admin/permissions.ts";

test("roles default to no permissions for unknown or absent identities", () => {
  assert.deepEqual(normalizeStaffRoles(null), []);
  assert.deepEqual(normalizeStaffRoles(["owner", "owner", "admin", "superuser", null]), ["owner", "admin"]);
  assert.equal(hasPermission([], "admin:read"), false);
});

test("editor receives draft-only access and cannot publish or administer accounts", () => {
  assert.equal(hasPermission(["editor"], "admin:read"), true);
  assert.equal(hasPermission(["editor"], "content:draft"), true);
  assert.equal(hasPermission(["editor"], "content:publish"), false);
  assert.equal(hasPermission(["editor"], "media:manage"), false);
  assert.equal(hasPermission(["editor"], "staff:manage"), false);
  assert.equal(hasPermission(["editor"], "documents:owner"), false);
});

test("administrator has catalog/publication/media rights but no owner powers", () => {
  assert.equal(hasPermission(["admin"], "content:publish"), true);
  assert.equal(hasPermission(["admin"], "media:manage"), true);
  assert.equal(hasPermission(["admin"], "staff:manage"), false);
  assert.equal(hasPermission(["admin"], "documents:owner"), false);
});

test("owner is authorized for the complete declared administrative permission set", () => {
  for (const permission of ["admin:read", "content:draft", "content:publish", "media:manage", "staff:manage", "documents:owner"] as const) {
    assert.equal(hasPermission(["owner"], permission), true, permission);
    assert.equal(canPerformAdminOperation(["owner"], "aal2", permission), true, permission);
  }
});

test("no privileged permission is effective at AAL1", () => {
  for (const role of ["owner", "admin", "editor"] as const) {
    for (const permission of ["admin:read", "content:draft", "content:publish", "media:manage", "staff:manage", "documents:owner"] as const) {
      assert.equal(canPerformAdminOperation([role], "aal1", permission), false, `${role}/${permission}`);
    }
  }
});

test("return destination accepts only local administrative paths", () => {
  assert.equal(safeAdminReturnPath("/admin/staff?tab=active#staff"), "/admin/staff?tab=active#staff");
  assert.equal(safeAdminReturnPath("https://evil.example/admin"), "/admin");
  assert.equal(safeAdminReturnPath("//evil.example/admin"), "/admin");
  assert.equal(safeAdminReturnPath("/administrator"), "/admin");
  assert.equal(safeAdminReturnPath("/admin\\@evil.example"), "/admin");
  assert.equal(safeAdminReturnPath("/public"), "/admin");
});

test("authorization SQL keeps MFA, role assignment and invitation checks server-side", async () => {
  const migration = await readFile(new URL("../../supabase/migrations/20261210000300_phase06_auth_authorization.sql", import.meta.url), "utf8");
  assert.match(migration, /auth\.jwt\(\)\s*->>\s*'aal'[^\n]*'aal2'/);
  assert.match(migration, /CREATE OR REPLACE FUNCTION public\.phase06_activate_staff_invitation\(\)/);
  assert.match(migration, /email_confirmed_at/);
  assert.match(migration, /requested_role/);
  assert.match(migration, /cannot revoke the last active owner/);
  assert.match(migration, /private_document_relation_guard/);
  assert.doesNotMatch(migration, /ALTER\s+TABLE\s+storage\.objects/i);
  assert.match(migration, /CREATE POLICY phase06_private_document_relation_guard\s+ON public\.listing_documents/i);
});

test("password recovery preserves MFA and gates changes on AAL2", async () => {
  const page = await readFile(new URL("../../src/app/admin/password/update/page.tsx", import.meta.url), "utf8");
  const integration = await readFile(new URL("../../scripts/phase06-local-runtime-acceptance.mts", import.meta.url), "utf8");
  assert.match(page, /getAuthenticatorAssuranceLevel/);
  assert.match(page, /MfaChallengeForm nextPath="\/admin\/password\/update"/);
  assert.match(integration, /recoveryAal1\.nextLevel, "aal2"/);
});

test("signup remains disabled in local config and application contains no public signup call", async () => {
  const config = await readFile(new URL("../../supabase/config.toml", import.meta.url), "utf8");
  const actions = await readFile(new URL("../../src/app/admin/actions.ts", import.meta.url), "utf8");
  assert.match(config, /enable_signup\s*=\s*false/);
  assert.doesNotMatch(actions, /auth\.signUp\s*\(/);
  assert.match(actions, /inviteUserByEmail/);
  assert.match(actions, /resetPasswordForEmail/);
});

test("invite and recovery templates route token hashes through the same-origin callback", async () => {
  const invite = await readFile(new URL("../../supabase/templates/phase06_invite.html", import.meta.url), "utf8");
  const recovery = await readFile(new URL("../../supabase/templates/phase06_recovery.html", import.meta.url), "utf8");
  const callback = await readFile(new URL("../../src/app/auth/confirm/route.ts", import.meta.url), "utf8");
  assert.match(invite, /\.RedirectTo[^]*\.TokenHash[^]*type=invite/);
  assert.match(recovery, /\.RedirectTo[^]*\.TokenHash[^]*type=recovery/);
  assert.match(callback, /verifyOtp\(\{ token_hash: tokenHash/);
  assert.match(callback, /safeAdminReturnPath/);
});

test("server upload and signing boundaries use allowlisted roles and fail-closed storage controls", async () => {
  const upload = await readFile(new URL("../../src/app/api/admin/media/upload/route.ts", import.meta.url), "utf8");
  const adapter = await readFile(new URL("../../src/services/media/supabase-adapter.ts", import.meta.url), "utf8");
  const documents = await readFile(new URL("../../src/app/api/admin/media/[assetId]/document/route.ts", import.meta.url), "utf8");
  assert.match(upload, /requireRequestAccess\("content:draft"\)/);
  assert.match(upload, /entityType !== "machine"[^]*role === "owner" \|\| role === "admin"/);
  assert.match(upload, /origin !== request\.nextUrl\.origin/);
  assert.match(upload, /phase081_attach_media/);
  assert.match(upload, /p_expected_version: expectedVersion/);
  assert.match(upload, /private_document[^]*roles\.includes\("owner"\)/);
  assert.match(adapter, /upsert:\s*false/);
  assert.match(adapter, /phase081_set_main_image/);
  assert.match(adapter, /expiresInSeconds > 300/);
  assert.match(documents, /getAuthorizedDocumentUrl/);
});
