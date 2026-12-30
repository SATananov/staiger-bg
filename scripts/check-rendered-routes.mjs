import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer, connect } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { existsSync } from "node:fs";

const require = createRequire(import.meta.url);
assert.ok(existsSync(".next/BUILD_ID"), "Run npm run build before check:routes");
const next = require.resolve("next/dist/bin/next");
const port = await new Promise((resolve, reject) => {
  const server = createServer();
  server.once("error", reject);
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    server.close(() => resolve(address.port));
  });
});
const server = spawn(process.execPath, [next, "start", "-H", "127.0.0.1", "-p", String(port)], {
  stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NODE_ENV: "production" }
});
let output = "", exited = false, spawnError;
const capture = chunk => { output = (output + chunk.toString()).slice(-8000); };
server.stdout.on("data", capture);
server.stderr.on("data", capture);
server.on("error", error => { spawnError = error; exited = true; });
server.on("exit", () => { exited = true; });
const reachable = () => new Promise(resolve => {
  const socket = connect(port, "127.0.0.1");
  socket.once("connect", () => { socket.destroy(); resolve(true); });
  socket.once("error", () => resolve(false));
  socket.setTimeout(500, () => { socket.destroy(); resolve(false); });
});
const locales = ["bg", "en", "el", "sr"];
const paths = ["", "rentals", "sales", "contacts", "service", "service/mobile", "transport", "projects", "about", "legal/privacy", "legal/terms", "rentals/category/mobile-cranes"];
const failures = [];
let checked = 0;
try {
  let ready = false;
  for (let i = 0; i < 120 && !exited; i++) {
    if (await reachable()) { ready = true; break; }
    await sleep(500);
  }
  if (!ready) throw new Error("Local Next.js server did not start: " + (spawnError?.message ?? output));
  const check = async (locale, path) => {
    const route = "/" + locale + (path ? "/" + path : "");
    try {
      const response = await fetch("http://127.0.0.1:" + port + route, {
        redirect: "manual", signal: AbortSignal.timeout(90000)
      });
      assert.equal(response.status, 200, "HTTP " + response.status);
      const html = await response.text();
      assert.ok(html.match(/<html[^>]*>/)?.[0].includes('lang="' + locale + '"'), "Wrong document language");
      if (!path) {
        const hero = [...html.matchAll(/<section\b[^>]*>/g)].map(m => m[0])
          .find(tag => /class="[^"]*\bhero-slider\b/.test(tag));
        assert.ok(hero, "Missing hero slider");
        const active = hero.match(/data-slide="(rentals|sales|service|transport|projects)"/)?.[1];
        assert.ok(active, "Invalid active hero slide");
        const start = html.indexOf(hero), end = html.indexOf("</section>", start);
        assert.ok(end > start, "Incomplete hero");
        const section = html.slice(start, end);
        assert.ok(section.includes("<h1>"), "Missing hero heading");
        assert.ok(section.includes('href="/' + locale + '/' + active + '"'), "Missing active hero CTA");
        assert.ok(html.includes('href="/' + locale + '/rentals"'), "Missing rentals link");
        assert.ok(html.includes("section--rentals") && html.includes("section--sales"), "Missing catalog sections");
      }
      checked++;
    } catch (error) { failures.push(route + " — " + error.message); }
  };
  for (const locale of locales) {
    for (let i = 0; i < paths.length; i += 3) {
      await Promise.all(paths.slice(i, i + 3).map(path => check(locale, path)));
    }
  }
  if (failures.length) throw new Error("Route checks failed:\n" + failures.join("\n"));
  console.log(JSON.stringify({ status: "PASS", locales, routes_checked: checked }, null, 2));
} finally {
  server.kill();
}
