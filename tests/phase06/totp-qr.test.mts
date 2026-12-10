import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeTotpQrDataUri } from "../../src/app/admin/totp-qr.ts";

test("normalizes the exact Supabase SDK SVG data URI format", () => {
  // auth-js prefixes the raw server SVG with `data:image/svg+xml;utf-8,`.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280"><path fill="#123456" d="M0 0h8v8z"/><text>synthetic 100%</text></svg>';
  const sdkEnrollResponse = {
    data: { id: "synthetic-factor-id", totp: { qr_code: `data:image/svg+xml;utf-8,${svg}` } },
    error: null,
  };
  const normalized = normalizeTotpQrDataUri(sdkEnrollResponse.data.totp.qr_code);

  assert.ok(normalized?.startsWith("data:image/svg+xml;base64,"));
  const payload = normalized!.slice("data:image/svg+xml;base64,".length);
  assert.equal(Buffer.from(payload, "base64").toString("utf8"), svg);
});

test("accepts percent-encoded SVG and rejects malformed or active-content data", () => {
  assert.ok(normalizeTotpQrDataUri(`data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"></svg>')}`));
  assert.equal(normalizeTotpQrDataUri("data:image/svg+xml;utf8,%E0%A4%A"), null);
  assert.equal(normalizeTotpQrDataUri(`data:image/svg+xml;utf8,${encodeURIComponent('<svg><script>alert(1)</script></svg>')}`), null);
  assert.equal(normalizeTotpQrDataUri("https://example.test/qr.svg"), null);
});
