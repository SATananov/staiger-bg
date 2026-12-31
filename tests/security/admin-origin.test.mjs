import test from "node:test";
import assert from "node:assert/strict";
import { isAllowedAdminMutationOrigin } from "../../src/lib/security/admin-origin.ts";

const production = {
  siteUrl: "https://staiger.example",
  extraOrigins: "https://preview.example",
  development: false,
};
function request(origin, host, fetchSite) {
  const headers = new Headers();
  if (origin !== null) headers.set("origin", origin);
  if (host !== null) headers.set("host", host);
  if (fetchSite !== undefined) headers.set("sec-fetch-site", fetchSite);
  return { headers };
}
test("accepts the configured same-origin site and explicitly allowed hosts", () => {
  assert.equal(isAllowedAdminMutationOrigin(request("https://staiger.example", "staiger.example", "same-origin"), production), true);
  assert.equal(isAllowedAdminMutationOrigin(request("https://preview.example", "preview.example"), production), true);
});
test("rejects foreign, missing, malformed and opaque origins", () => {
  for (const [origin, host, site] of [
    ["https://evil.example", "staiger.example"],
    ["https://evil.example", "evil.example"],
    [null, "staiger.example"],
    ["null", "staiger.example"],
    ["https://staiger.example/path", "staiger.example"],
    ["https://staiger.example@evil.example", "evil.example"],
    ["http://staiger.example", "staiger.example"],
    ["https://staiger.example", null],
    ["https://staiger.example", "staiger.example", "cross-site"],
    ["https://staiger.example", "staiger.example", "same-site"],
  ]) assert.equal(isAllowedAdminMutationOrigin(request(origin, host, site), production), false);
});
test("fails closed without production configuration and ignores forwarded headers", () => {
  const req = request("https://evil.example", "evil.example");
  req.headers.set("x-forwarded-host", "staiger.example");
  req.headers.set("x-forwarded-proto", "https");
  assert.equal(isAllowedAdminMutationOrigin(req, production), false);


  assert.equal(isAllowedAdminMutationOrigin(request("https://staiger.example", "staiger.example"), {}), false);
});
test("allows loopback origins only in development", () => {
  const req = request("http://127.0.0.1:3000", "127.0.0.1:3000", "same-origin");
  assert.equal(isAllowedAdminMutationOrigin(req, { development: true }), true);
  assert.equal(isAllowedAdminMutationOrigin(req, { siteUrl: "http://127.0.0.1:3000" }), true);
  assert.equal(isAllowedAdminMutationOrigin(request("http://127.0.0.1:3001", "127.0.0.1:3001"), { siteUrl: "http://127.0.0.1:3000" }), false);
  assert.equal(isAllowedAdminMutationOrigin(req, production), false);


  assert.equal(isAllowedAdminMutationOrigin(request("http://localhost.evil.example:3000", "localhost.evil.example:3000"), { development: true }), false);
});

test("every admin mutation handler checks the shared guard before doing work", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const { join, relative } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const ts = (await import("typescript")).default;
  const root = fileURLToPath(new URL("../../src/app/api/admin/", import.meta.url));
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isDirectory()) { await walk(file); continue; }
      if (entry.name !== "route.ts" || relative(root, file).replaceAll("\\", "/") === "legacy/import/route.ts") continue;
      const source = ts.createSourceFile(file, await readFile(file, "utf8"), ts.ScriptTarget.Latest, true);
      for (const node of source.statements) {
        if (!ts.isFunctionDeclaration(node) || !node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword) ||
            !["POST", "PUT", "PATCH", "DELETE"].includes(node.name?.text)) continue;
        const first = node.body?.statements[0];
        assert.ok(first && ts.isIfStatement(first) &&
          first.expression.getText(source).startsWith("!isAllowedAdminMutationOrigin("), file + ":" + node.name.text);
      }
    }
  }
  await walk(root);
});

test("ignores conflicting proxy headers and requires an exact preview host", () => {
  const trusted = request("https://staiger.example", "staiger.example", "same-origin");
  trusted.headers.set("x-forwarded-host", "evil.example");
  trusted.headers.set("x-forwarded-proto", "http");
  assert.equal(isAllowedAdminMutationOrigin(trusted, production), true);

  const spoofed = request("https://evil.example", "staiger.example");
  spoofed.headers.set("x-forwarded-host", "evil.example");
  spoofed.headers.set("x-forwarded-proto", "https");
  assert.equal(isAllowedAdminMutationOrigin(spoofed, production), false);
  assert.equal(isAllowedAdminMutationOrigin(request("https://preview.example", "staiger.example"), production), false);
  assert.equal(isAllowedAdminMutationOrigin(request("https://other.preview.example", "other.preview.example"), production), false);
});
