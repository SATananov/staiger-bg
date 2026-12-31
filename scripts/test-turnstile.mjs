import test from "node:test";
import assert from "node:assert/strict";
import { officialTestSecrets, verifyTurnstileToken } from "../src/lib/turnstile/verify.ts";

const base = { token: "XXXX.DUMMY.TOKEN.XXXX", secret: officialTestSecrets[0], action: "rental",
  hostnames: ["localhost"], allowTestKeys: true };
const response = (body) => async () => Response.json(body);

test("official test responses and production rejection", async () => {
  assert.equal(await verifyTurnstileToken({ ...base, fetcher: response({ success: true, hostname: "example.com" }) }), "valid");
  assert.equal(await verifyTurnstileToken({ ...base, secret: officialTestSecrets[1], fetcher: response({ success: false }) }), "invalid");
  assert.equal(await verifyTurnstileToken({ ...base, secret: officialTestSecrets[2], fetcher: response({ success: false, "error-codes": ["timeout-or-duplicate"] }) }), "invalid");
  assert.equal(await verifyTurnstileToken({ ...base, allowTestKeys: false, fetcher: response({ success: true }) }), "unavailable");
});

test("reject missing tokens, wrong action/hostname, and outages", async () => {
  const real = { ...base, secret: "unit-test-secret", allowTestKeys: false };
  assert.equal(await verifyTurnstileToken({ ...real, token: "" }), "invalid");
  assert.equal(await verifyTurnstileToken({ ...real, token: "x".repeat(2049) }), "invalid");
  assert.equal(await verifyTurnstileToken({ ...real, fetcher: response({ success: true, hostname: "evil.example", action: "rental" }) }), "invalid");
  assert.equal(await verifyTurnstileToken({ ...real, fetcher: response({ success: true, hostname: "localhost", action: "service" }) }), "invalid");
  assert.equal(await verifyTurnstileToken({ ...real, fetcher: response({ success: true, hostname: "localhost", action: "rental" }) }), "valid");
  assert.equal(await verifyTurnstileToken({ ...real, fetcher: async () => { throw new Error("offline"); } }), "unavailable");
});

test("Cloudflare Siteverify with official test secrets", { skip: process.env.TURNSTILE_LIVE_TEST !== "1" }, async () => {
  for (const [index, expected] of [[0, "valid"], [1, "invalid"], [2, "invalid"]]) {
    assert.equal(await verifyTurnstileToken({ ...base, secret: officialTestSecrets[index] }), expected);
  }
});

test("shared rate limiter fails closed on errors and unexpected responses", async () => {
  const { sharedLimitDecision } = await import("../src/lib/turnstile/rate-decision.ts");
  assert.equal(sharedLimitDecision(true, null), "valid");
  assert.equal(sharedLimitDecision(false, null), "rate");
  for (const data of [null, undefined, "true", {}]) {
    assert.equal(sharedLimitDecision(data, null), "unavailable");
  }
  assert.equal(sharedLimitDecision(true, new Error("database unavailable")), "unavailable");
});
