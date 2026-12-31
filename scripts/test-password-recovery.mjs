import test from "node:test";
import assert from "node:assert/strict";
import { passwordAccessDecision, authCallbackMode } from "../src/lib/admin/password-security.ts";
import { safeAdminReturnPath } from "../src/lib/admin/permissions.ts";

const base = { authenticated: true, activeStaff: true, assurance: "aal1", verifiedFactors: [] };
test("only authenticated active staff can change a password", () => {
  assert.equal(passwordAccessDecision({ ...base, authenticated: false }), "unauthenticated");
  assert.equal(passwordAccessDecision({ ...base, activeStaff: false, assurance: "aal2" }), "not_staff");
  assert.equal(passwordAccessDecision(base), "mfa_enroll");
  assert.equal(passwordAccessDecision({ ...base, assurance: "aal2" }), "allowed");
});
test("verified MFA requires AAL2 and fails closed for unsupported factors", () => {
  const verifiedFactors = [{ factor_type: "totp", status: "verified" }];
  assert.equal(passwordAccessDecision({ ...base, verifiedFactors }), "mfa_required");
  assert.equal(passwordAccessDecision({ ...base, verifiedFactors, assurance: "aal2" }), "allowed");
  assert.equal(passwordAccessDecision({ ...base, verifiedFactors: [{ factor_type: "phone", status: "verified" }] }), "mfa_unavailable");
  assert.equal(passwordAccessDecision({ ...base, assurance: null }), "unavailable");
  assert.equal(passwordAccessDecision({ ...base, verifiedFactors: [{ factor_type: "totp", status: "unverified" }] }), "mfa_enroll");
});
test("callback rejects ambiguous, unsupported and oversized tokens", () => {
  assert.equal(authCallbackMode("", "hash", "recovery"), "recovery");
  assert.equal(authCallbackMode("", "hash", "invite"), "invite");
  assert.equal(authCallbackMode("code", "", ""), "code");
  assert.equal(authCallbackMode("code", "hash", "recovery"), null);
  assert.equal(authCallbackMode("", "hash", "signup"), null);
  assert.equal(authCallbackMode("", "x".repeat(2049), "recovery"), null);
  assert.equal(authCallbackMode("", "", ""), null);
});
test("callback destinations cannot escape admin", () => {
  for (const path of ["https://evil.example", "//evil.example", "/\\evil.example", "/admin/../outside", "/admin\nX"]) {
    assert.equal(safeAdminReturnPath(path), "/admin");
  }
  assert.equal(safeAdminReturnPath("/admin/password/update"), "/admin/password/update");
});

test("new invitation requires activation and verified MFA before password setup", () => {
  const invited = { ...base, activeStaff: false };
  assert.equal(passwordAccessDecision(invited), "not_staff");
  assert.equal(passwordAccessDecision({ ...invited, assurance: "aal2" }), "not_staff");
  const activated = { ...invited, activeStaff: true };
  assert.equal(passwordAccessDecision(activated), "mfa_enroll");
  const enrolled = { ...activated, verifiedFactors: [{ factor_type: "totp", status: "verified" }] };
  assert.equal(passwordAccessDecision(enrolled), "mfa_required");
  assert.equal(passwordAccessDecision({ ...enrolled, assurance: "aal2" }), "allowed");
});
