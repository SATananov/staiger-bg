import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const execAsync = promisify(execFile);
// This test only creates and removes its own database in the local rehearsal container.
const container = "supabase_db_staiger-rehearsal-d619fd5";
const db = "turnstile_review_" + randomUUID().replaceAll("-", "");
const docker = (args, input) => execFileSync("docker", args, { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const psql = (database, sql) => docker(["exec", "-i", container, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database, "-At"], sql);
assert.equal(docker(["inspect", "--format", "{{.State.Running}}", container]), "true");
let created = false;
try {
  psql("postgres", 'CREATE DATABASE "' + db + '";');
  created = true;
  psql(db, "CREATE SCHEMA private;");
  psql(db, readFileSync(new URL("../supabase/migrations/20270101000100_public_turnstile_limits.sql", import.meta.url), "utf8"));
  const grants = psql(db, `SELECT
    NOT has_function_privilege('anon','public.limit_public_turnstile_submission(text,text)','EXECUTE')
    AND NOT has_function_privilege('authenticated','public.limit_public_turnstile_submission(text,text)','EXECUTE')
    AND has_function_privilege('service_role','public.limit_public_turnstile_submission(text,text)','EXECUTE')
    AND NOT has_table_privilege('service_role','private.public_turnstile_limits','SELECT')
    AND (SELECT relrowsecurity FROM pg_class WHERE oid='private.public_turnstile_limits'::regclass);`);
  assert.equal(grants, "t");
  assert.equal(psql(db, "SELECT public.limit_public_turnstile_submission('bad','rental');"), "f");
  assert.equal(psql(db, "SELECT count(*) FROM private.public_turnstile_limits;"), "0");
  const calls = await Promise.all(Array.from({ length: 25 }, () =>
    execAsync("docker", ["exec", container, "psql", "-X", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", db, "-Atc",
      "SET ROLE service_role; SELECT public.limit_public_turnstile_submission(repeat('a',64),'rental');"], { maxBuffer: 1024 * 1024 })
  ));
  const results = calls.map(({ stdout }) => stdout.trim().split(/\r?\n/).at(-1));
  assert.equal(results.filter(x => x === "t").length, 10);
  assert.equal(results.filter(x => x === "f").length, 15);
  psql(db, "TRUNCATE private.public_turnstile_limits;");
  const flood = psql(db, `WITH results AS MATERIALIZED (
    SELECT public.limit_public_turnstile_submission(repeat('a',64),'rental') AS ok
    FROM generate_series(1,310)
  ) SELECT count(*) FILTER (WHERE ok), count(*) FILTER (WHERE NOT ok) FROM results;`);
  assert.equal(flood, "10|300");
  assert.equal(psql(db, "SELECT public.limit_public_turnstile_submission(repeat('b',64),'rental');"), "t");
  assert.equal(psql(db, "SELECT hits FROM private.public_turnstile_limits WHERE bucket='global' AND action='all';"), "11");
  psql(db, "TRUNCATE private.public_turnstile_limits;");
  const global = psql(db, `WITH results AS MATERIALIZED (
    SELECT public.limit_public_turnstile_submission(md5(i::text)||md5(i::text),'service') AS ok
    FROM generate_series(1,31) i CROSS JOIN generate_series(1,10) j
  ) SELECT count(*) FILTER (WHERE ok), count(*) FILTER (WHERE NOT ok) FROM results;`);
  assert.equal(global, "300|10");
  console.log("PASS migration, grants, RLS, invalid input, 25 concurrent calls (10 allowed/15 denied), flood isolation (310 requests, other bucket allowed), global limit (300 allowed/10 denied)");
} finally {
  if (created) psql("postgres", 'DROP DATABASE "' + db + '";');
}
