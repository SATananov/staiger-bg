import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { createSupabaseMediaServices } from "../src/services/media/supabase-adapter.ts";
import { getAuthorizedDocumentUrl, getControlledMediaUrl, ingestMedia } from "../src/services/media/service.ts";

const endpoint = process.env.PHASE06_LOCAL_API_URL ?? "";
const publishableKey = process.env.PHASE06_LOCAL_PUBLISHABLE_KEY ?? "";
const serviceKey = process.env.PHASE06_LOCAL_SERVICE_ROLE_KEY ?? "";
const databaseContainer = "supabase_db_staiger-bg-phase06-local";
const mailpit = "http://127.0.0.1:55324";
const api = new URL(endpoint || "http://127.0.0.1");
assert.equal(api.hostname, "127.0.0.1", "Only the disposable loopback Supabase project is permitted.");
assert.equal(api.port, "55321", "Unexpected API port; refusing to run against any other project.");
assert.ok(publishableKey && serviceKey, "Local CLI keys are required in the process environment.");

const publicOptions = { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } };
const authAdmin = createClient(endpoint, serviceKey, publicOptions);
const serviceClient = createClient(endpoint, serviceKey, publicOptions);
const anonClient = createClient(endpoint, publishableKey, publicOptions);

function clientForUser() {
  return createClient(endpoint, publishableKey, publicOptions);
}

function checkNoError<T>(result: { data: T; error: { message: string; code?: string } | null }, label: string): T {
  assert.ifError(result.error ? new Error(`${label}: ${result.error.code ?? "request_failed"}`) : null);
  return result.data;
}

function checkPresent<T>(result: { data: T; error: { message: string; code?: string } | null }, label: string): NonNullable<T> {
  assert.ifError(result.error ? new Error(`${label}: ${result.error.code ?? "request_failed"}`) : null);
  assert.notEqual(result.data, null, `${label} returned no data.`);
  return result.data as NonNullable<T>;
}

function checkUser(result: { data: { user: { id: string; email?: string | undefined; email_confirmed_at?: string | undefined } | null }; error: { message: string; code?: string } | null }, label: string) {
  assert.ifError(result.error ? new Error(`${label}: ${result.error.code ?? "request_failed"}`) : null);
  assert.ok(result.data.user, `${label} returned no user.`);
  return result.data.user;
}

function expectDenied(result: { error: { code?: string; status?: number } | null }, label: string) {
  assert.ok(result.error, `${label} unexpectedly succeeded`);
}

function safePdf(): Buffer {
  const parts = [
    "%PDF-1.4\n",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\n",
  ];
  const offsets = [0];
  let length = Buffer.byteLength(parts[0]!);
  for (const part of parts.slice(1)) { offsets.push(length); length += Buffer.byteLength(part); }
  const xrefOffset = length;
  const xref = `xref\n0 4\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(parts.join("") + xref, "latin1");
}

function base32Decode(secret: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secret.replace(/=+$/g, "").toUpperCase()) {
    const value = alphabet.indexOf(ch);
    assert.ok(value >= 0, "Supabase returned an invalid TOTP secret encoding.");
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let offset = 0; offset + 8 <= bits.length; offset += 8) bytes.push(Number.parseInt(bits.slice(offset, offset + 8), 2));
  return Buffer.from(bytes);
}

function totp(secret: string): string {
  const counter = Math.floor(Date.now() / 30_000);
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac("sha1", base32Decode(secret)).update(counterBuffer).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return value.toString().padStart(6, "0");
}

async function factorAndVerify(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Phase 06 disposable acceptance" });
  assert.ifError(error);
  assert.ok(data.id && data.totp?.secret, "TOTP factor enrollment did not return a local factor.");
  const { error: verifyError } = await client.auth.mfa.challengeAndVerify({ factorId: data.id, code: totp(data.totp.secret) });
  assert.ifError(verifyError);
  const { data: assurance, error: assuranceError } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  assert.ifError(assuranceError);
  assert.equal(assurance.currentLevel, "aal2", "A verified factor must elevate the real Auth session to AAL2.");
  return data.totp.secret;
}

async function createConfirmedUser(label: string, metadata: Record<string, unknown> = {}) {
  const suffix = randomUUID();
  const email = `phase06-${label}-${suffix}@example.invalid`;
  const password = `${randomBytes(20).toString("base64url")}Aa1!`;
  const { data, error } = await authAdmin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: metadata });
  assert.ifError(error);
  assert.ok(data.user?.id, `Local synthetic ${label} user was not created.`);
  const client = clientForUser();
  const login = await client.auth.signInWithPassword({ email, password });
  assert.ifError(login.error);
  assert.ok(login.data.user?.id);
  return { id: login.data.user.id, email, password, client };
}

function bootstrapFirstOwner(userId: string): void {
  assert.match(userId, /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  const sql = `BEGIN; INSERT INTO private.profiles(user_id) VALUES ('${userId}'::uuid) ON CONFLICT DO NOTHING; INSERT INTO private.user_roles(user_id,role,granted_by) VALUES ('${userId}'::uuid,'owner',NULL) ON CONFLICT DO NOTHING; INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES (NULL,'phase06_local_test_bootstrap','private.user_roles','${userId}'::uuid,'{"role":"owner"}'::jsonb); COMMIT;`;
  execFileSync("docker", ["exec", databaseContainer, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-c", sql], { stdio: "pipe" });
}

async function inviteEmail(token: string, email: string): Promise<{ tokenHash: string; type: string }> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const listResponse = await fetch(`${mailpit}/api/v1/messages?limit=100`);
    assert.equal(listResponse.status, 200, "Local Mailpit API unavailable.");
    const result = await listResponse.json() as { messages?: Array<Record<string, unknown>> };
    const messages = result.messages ?? [];
    const candidate = messages.find((row) => JSON.stringify(row).toLowerCase().includes(email.toLowerCase()));
    if (candidate) {
      const id = String(candidate.ID ?? candidate.Id ?? candidate.id ?? "");
      assert.ok(id, "Mailpit returned a message without an ID.");
      const detailResponse = await fetch(`${mailpit}/api/v1/message/${encodeURIComponent(id)}`);
      assert.equal(detailResponse.status, 200);
      const detail = await detailResponse.json() as Record<string, unknown>;
      const html = String(detail.HTML ?? detail.Html ?? detail.html ?? "");
      const rawLink = html.match(/href=["']([^"']+)["']/i)?.[1];
      assert.ok(rawLink, "The local auth template did not contain a confirmation link.");
      const link = rawLink.replaceAll("&amp;", "&").replaceAll("&#x2F;", "/");
      const parsed = new URL(link);
      const tokenHash = parsed.searchParams.get("token_hash") ?? "";
      const type = parsed.searchParams.get("type") ?? "";
      assert.ok(tokenHash, "The invite/recovery template must carry a server-verified token hash.");
      assert.equal(type, token);
      return { tokenHash, type };
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error("Expected synthetic auth email was not captured by local Mailpit.");
}

async function seedCatalog(owner: SupabaseClient) {
  const slug = `phase06-${randomUUID().replaceAll("-", "").slice(0, 20)}`;
  const category = checkPresent(await owner.from("categories").insert({ slug }).select("id").single(), "owner category insert");
  const machine = checkPresent(await owner.from("machines").insert({ category_id: category.id, catalog_number: `P06-${randomUUID()}` }).select("id").single(), "owner machine insert");
  const listing = checkPresent(await owner.from("listings").insert({ machine_id: machine.id, kind: "sale", listing_code: `P06-${randomUUID()}`, sale_status: "available" }).select("id").single(), "owner listing insert");
  return { categoryId: category.id as string, machineId: machine.id as string, listingId: listing.id as string };
}

async function main() {
  const signingUp = await anonClient.auth.signUp({ email: `phase06-signup-${randomUUID()}@example.invalid`, password: `${randomBytes(20).toString("base64url")}Aa1!` });
  assert.ok(signingUp.error, "Public sign-up must be disabled in the local Supabase Auth service.");

  const owner = await createConfirmedUser("owner", { role: "owner", app_role: "owner" });
  assert.deepEqual(checkNoError(await owner.client.rpc("phase06_current_staff_roles"), "pre-bootstrap owner role lookup"), [], "Untrusted metadata must not create staff roles.");
  expectDenied(await owner.client.rpc("phase06_request_staff_invitation", { p_email: "nobody@example.invalid", p_role: "editor" }), "unprivileged invite before owner bootstrap");
  await factorAndVerify(owner.client);
  expectDenied(await owner.client.from("categories").insert({ slug: `phase06-aal1-${randomUUID()}` }), "unassigned identity catalog write");
  bootstrapFirstOwner(owner.id);
  assert.deepEqual(checkNoError(await owner.client.rpc("phase06_current_staff_roles"), "owner role lookup"), ["owner"]);

  const ownerAal1 = clientForUser();
  const ownerLogin = await ownerAal1.auth.signInWithPassword({ email: owner.email, password: owner.password });
  assert.ifError(ownerLogin.error);
  assert.equal(checkPresent(await ownerAal1.auth.mfa.getAuthenticatorAssuranceLevel(), "owner AAL1").currentLevel, "aal1");
  assert.deepEqual(checkNoError(await ownerAal1.rpc("phase06_current_staff_roles"), "AAL1 role projection"), ["owner"]);
  expectDenied(await ownerAal1.from("categories").insert({ slug: `phase06-aal1-${randomUUID()}` }), "owner RLS write at AAL1");
  expectDenied(await ownerAal1.rpc("phase06_request_staff_invitation", { p_email: `denied-${randomUUID()}@example.invalid`, p_role: "editor" }), "owner privileged RPC at AAL1");

  const blockedAnonRpc = await anonClient.rpc("phase06_owner_staff_list");
  expectDenied(blockedAnonRpc, "anonymous owner staff list");
  const { data: anonCatalog, error: anonReadError } = await anonClient.from("categories").select("id");
  assert.ifError(anonReadError);
  assert.deepEqual(anonCatalog, [], "No public draft categories should be visible.");

  const ownerAal2 = owner.client;
  const editorEmail = `phase06-editor-${randomUUID()}@example.invalid`;
  const { data: inviteId, error: invitePrepareError } = await ownerAal2.rpc("phase06_request_staff_invitation", {
    p_email: editorEmail,
    p_role: "editor",
  });
  assert.ifError(invitePrepareError);
  assert.ok(inviteId);
  const redirectTo = "http://127.0.0.1:55321/auth/confirm?next=%2Fadmin%2Factivate";
  const { error: authInviteError } = await authAdmin.auth.admin.inviteUserByEmail(editorEmail, { redirectTo });
  assert.ifError(authInviteError);
  assert.ifError((await ownerAal2.rpc("phase06_mark_staff_invitation_sent", { p_invitation_id: inviteId })).error);
  const inviteToken = await inviteEmail("invite", editorEmail);
  const editor = clientForUser();
  assert.ifError((await editor.auth.verifyOtp({ token_hash: inviteToken.tokenHash, type: "invite" })).error);
  const invitedIdentity = checkUser(await editor.auth.getUser(), "invited user verification");
  assert.equal(invitedIdentity.email, editorEmail);
  const invitedSessionData = await editor.auth.getSession();
  assert.ifError(invitedSessionData.error);
  assert.ok(invitedSessionData.data.session, "Invited identity must have a verified session.");
  const invitedClaims = JSON.parse(Buffer.from(invitedSessionData.data.session.access_token.split(".")[1]!, "base64url").toString("utf8")) as { email?: string; sub?: string };
  assert.equal(invitedClaims.sub, invitedIdentity.id, "Verified invitation session must bind to the Auth user UUID.");
  assert.equal(invitedClaims.email, editorEmail, "Verified invitation JWT must carry the confirmed email address.");
  const confirmedInviteUser = checkUser(await authAdmin.auth.admin.getUserById(invitedIdentity.id), "invited Auth record");
  assert.ok(confirmedInviteUser.email_confirmed_at, "Invite verification must set the authoritative Auth email confirmation timestamp.");
  const pendingInvitations = checkNoError(await ownerAal2.rpc("phase06_owner_invitation_list"), "owner invitation status");
  assert.ok(pendingInvitations.some((invite: { email: string; status: string }) => invite.email === editorEmail && invite.status === "sent"), "Only a sent invitation can be activated.");
  const activation = await editor.rpc("phase06_activate_staff_invitation");
  assert.ifError(activation.error ? new Error(`invited staff activation: ${activation.error.code ?? "request_failed"}: ${activation.error.message}`) : null);
  assert.equal(activation.data, "editor");
  assert.deepEqual(checkNoError(await editor.rpc("phase06_current_staff_roles"), "activated editor roles"), ["editor"]);
  expectDenied(await editor.from("categories").insert({ slug: `phase06-editor-aal1-${randomUUID()}` }), "editor catalog write before MFA");
  const editorTotpSecret = await factorAndVerify(editor);

  const editorCategory = checkPresent(await editor.from("categories").insert({ slug: `phase06-editor-${randomUUID()}` }).select("id").single(), "editor draft insert");
  expectDenied(await editor.from("categories").update({ publication_status: "published", review_status: "approved" }).eq("id", editorCategory.id), "editor publish attempt");
  const editorIdentity = checkUser(await editor.auth.getUser(), "active editor identity");
  const editorId = editorIdentity.id;
  assert.ifError((await ownerAal2.rpc("phase06_set_staff_suspended", { p_user_id: editorId, p_suspended: true })).error);
  assert.deepEqual(checkNoError(await editor.rpc("phase06_current_staff_roles"), "suspended editor roles"), []);
  expectDenied(await editor.from("categories").insert({ slug: `phase06-suspended-${randomUUID()}` }), "suspended editor write");
  assert.ifError((await ownerAal2.rpc("phase06_set_staff_suspended", { p_user_id: editorId, p_suspended: false })).error);
  assert.deepEqual(checkNoError(await editor.rpc("phase06_current_staff_roles"), "reactivated editor roles"), ["editor"]);
  assert.ifError((await ownerAal2.rpc("phase06_set_staff_role", { p_user_id: editorId, p_role: "editor", p_grant: false })).error);
  assert.deepEqual(checkNoError(await editor.rpc("phase06_current_staff_roles"), "revoked editor roles"), []);
  expectDenied(await editor.from("categories").insert({ slug: `phase06-revoked-${randomUUID()}` }), "revoked editor write");

  expectDenied(await ownerAal2.rpc("phase06_set_staff_role", { p_user_id: owner.id, p_role: "owner", p_grant: false }), "revoke last active owner");
  expectDenied(await ownerAal2.rpc("phase06_set_staff_suspended", { p_user_id: owner.id, p_suspended: true }), "suspend last active owner");

  const administrator = await createConfirmedUser("admin", { role: "owner" });
  assert.ifError((await ownerAal2.rpc("phase06_set_staff_role", { p_user_id: administrator.id, p_role: "admin", p_grant: true })).error);
  assert.deepEqual(checkNoError(await administrator.client.rpc("phase06_current_staff_roles"), "admin role lookup"), ["admin"]);
  expectDenied(await administrator.client.rpc("phase06_owner_staff_list"), "admin owner staff list");
  expectDenied(await administrator.client.rpc("phase06_request_staff_invitation", { p_email: `admin-denied-${randomUUID()}@example.invalid`, p_role: "editor" }), "administrator invite attempt");
  await factorAndVerify(administrator.client);

  const catalog = await seedCatalog(ownerAal2);
  const imageBytes = await sharp({ create: { width: 48, height: 32, channels: 3, background: { r: 210, g: 25, b: 35 } } }).png().toBuffer();
  const mediaServices = createSupabaseMediaServices({ requestClient: ownerAal2, serviceClient });
  const imageResult = await ingestMedia({ services: mediaServices, entityId: catalog.machineId, mediaKind: "image", bytes: imageBytes, originalFilename: "test-machine.png", declaredMimeType: "image/png", provenance: { test: "phase06-local", actor: owner.id } });
  assert.equal(imageResult.source.processingStatus, "review");
  const storedSource = checkPresent(await serviceClient.storage.from("media-originals").download(imageResult.source.object.key), "source download");
  assert.deepEqual(Buffer.from(await storedSource.arrayBuffer()), imageBytes, "Original uploaded bytes must remain byte-identical.");
  assert.ifError((await ownerAal2.rpc("phase06_attach_media", { p_entity_kind: "machine", p_entity_id: catalog.machineId, p_media_id: imageResult.source.id })).error);
  assert.ifError((await serviceClient.from("categories").update({ publication_status: "published", review_status: "approved" }).eq("id", catalog.categoryId)).error);
  assert.ifError((await serviceClient.from("machines").update({ publication_status: "published", review_status: "approved" }).eq("id", catalog.machineId)).error);
  for (const derivative of imageResult.derivatives) {
    assert.ifError((await serviceClient.from("media_assets").update({ processing_status: "ready", review_status: "approved", is_public_approved: true }).eq("id", derivative.id)).error);
  }
  const publicVariantResult = await anonClient.rpc("phase06_approved_media_object", { p_asset_id: imageResult.source.id, p_variant: "main" }).maybeSingle();
  assert.ifError(publicVariantResult.error);
  const publicVariant = publicVariantResult.data as unknown as { bucket_id: "media-originals" | "machine-images" | "machine-documents" | "category-images" | "company-assets" | "project-images" | "private-documents"; object_key: string } | null;
  assert.ok(publicVariant?.object_key && publicVariant.bucket_id, "Approved derivative lookup must return a bounded Storage address.");
  expectDenied(await anonClient.storage.from(publicVariant!.bucket_id).download(publicVariant!.object_key), "anonymous direct private-bucket read");
  const signedImageUrl = await getControlledMediaUrl({ services: mediaServices, assetId: imageResult.source.id, variant: "main" });
  assert.equal((await fetch(signedImageUrl)).status, 200, "Published derivative signed access should work through Storage.");
  const expiringUrl = await mediaServices.storage.createSignedReadUrl({ bucket: publicVariant!.bucket_id, key: publicVariant!.object_key }, 1);
  assert.equal((await fetch(expiringUrl)).status, 200);
  await new Promise((resolve) => setTimeout(resolve, 1_300));
  assert.notEqual((await fetch(expiringUrl)).status, 200, "Expired Storage URL must stop working.");

  const privatePdf = await ingestMedia({ services: mediaServices, entityId: catalog.listingId, mediaKind: "private_document", bytes: safePdf(), originalFilename: "private-test.pdf", declaredMimeType: "application/pdf", provenance: { test: "phase06-local", actor: owner.id } });
  assert.equal(privatePdf.derivatives.length, 0);
  assert.ifError((await ownerAal2.rpc("phase06_attach_media", { p_entity_kind: "private_document", p_entity_id: catalog.listingId, p_media_id: privatePdf.source.id })).error);
  const privateDocumentUrl = await getAuthorizedDocumentUrl({ services: mediaServices, assetId: privatePdf.source.id, verifiedActorId: owner.id });
  const privateResponse = await fetch(privateDocumentUrl);
  assert.equal(privateResponse.status, 200, "Owner signed access to linked private PDF should work.");
  assert.deepEqual(Buffer.from(await privateResponse.arrayBuffer()), safePdf());
  const adminServices = createSupabaseMediaServices({ requestClient: administrator.client, serviceClient });
  await assert.rejects(() => getAuthorizedDocumentUrl({ services: adminServices, assetId: privatePdf.source.id, verifiedActorId: administrator.id }), /Authorized document|permitted/);
  expectDenied(await administrator.client.storage.from("private-documents").download(privatePdf.source.object.key), "administrator direct private-document read");

  const recoveryRedirect = "http://127.0.0.1:55321/auth/confirm?next=%2Fadmin%2Fpassword%2Fupdate";
  const recoveryRequest = await authAdmin.auth.resetPasswordForEmail(editorEmail, { redirectTo: recoveryRedirect });
  assert.ifError(recoveryRequest.error);
  const recovery = await inviteEmail("recovery", editorEmail);
  const recoveryClient = clientForUser();
  assert.ifError((await recoveryClient.auth.verifyOtp({ token_hash: recovery.tokenHash, type: "recovery" })).error);
  const recoveryAal1 = checkPresent(await recoveryClient.auth.mfa.getAuthenticatorAssuranceLevel(), "recovery MFA assurance");
  assert.equal(recoveryAal1.currentLevel, "aal1");
  assert.equal(recoveryAal1.nextLevel, "aal2", "Password recovery with an enrolled factor must require MFA elevation.");
  const editorFactors = checkPresent(await recoveryClient.auth.mfa.listFactors(), "recovery factor list");
  const editorFactor = editorFactors.totp.find((factor) => factor.status === "verified");
  assert.ok(editorFactor, "Password recovery must preserve the enrolled TOTP factor.");
  assert.ifError((await recoveryClient.auth.mfa.challengeAndVerify({ factorId: editorFactor.id, code: totp(editorTotpSecret) })).error);
  assert.equal(checkPresent(await recoveryClient.auth.mfa.getAuthenticatorAssuranceLevel(), "recovery elevated assurance").currentLevel, "aal2");
  assert.ifError((await recoveryClient.auth.updateUser({ password: `${randomBytes(20).toString("base64url")}Bb2!` })).error);
  const factors = checkPresent(await recoveryClient.auth.mfa.listFactors(), "post-recovery factor list");
  assert.ok(factors.totp.some((factor) => factor.status === "verified"), "Password recovery must leave TOTP factors enrolled.");

  await assert.ifError((await ownerAal2.auth.signOut({ scope: "global" })).error);
  const afterLogout = await ownerAal2.auth.getUser();
  assert.equal(afterLogout.data.user, null, "Global logout should clear the current session.");

  const mediaIds = [imageResult.source.id, ...imageResult.derivatives.map((item) => item.id), privatePdf.source.id];
  const cleanupRows = checkNoError(await serviceClient.from("media_assets").select("id,storage_key,storage_bucket").in("id", mediaIds), "media cleanup inventory") as Array<{ id: string; storage_key: string; storage_bucket: string }>;
  for (const bucket of new Set(cleanupRows.map((row) => row.storage_bucket))) {
    const keys = cleanupRows.filter((row) => row.storage_bucket === bucket).map((row) => row.storage_key);
    if (keys.length) assert.ifError((await serviceClient.storage.from(bucket).remove(keys)).error);
  }
  assert.ifError((await serviceClient.from("machine_media").delete().eq("machine_id", catalog.machineId)).error);
  assert.ifError((await serviceClient.from("listing_documents").delete().eq("listing_id", catalog.listingId)).error);
  assert.ifError((await serviceClient.from("media_assets").delete().in("id", mediaIds)).error);
  assert.ifError((await serviceClient.from("listings").delete().eq("id", catalog.listingId)).error);
  assert.ifError((await serviceClient.from("machines").delete().eq("id", catalog.machineId)).error);
  assert.ifError((await serviceClient.from("categories").delete().eq("id", catalog.categoryId)).error);

  console.log("LOCAL_SUPABASE_PHASE06_ACCEPTANCE_PASS: Auth invite/recovery, TOTP AAL2, PostgREST RLS, role lifecycle, MFA denial, Storage upload/byte preservation/publication/signing/expiry and owner-only document access verified.");
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Local Phase 06 acceptance failed.";
  console.error(`LOCAL_SUPABASE_PHASE06_ACCEPTANCE_FAIL: ${message}`);
  process.exitCode = 1;
});
