import { execFileSync } from "node:child_process";

const expectedProject = "staiger-bg-phase08-local";
const expectedApi = "http://127.0.0.1:56321";
const expectedMigrations = Number(process.env.M09_IMPORT_EXPECTED_MIGRATIONS ?? 17);
if (![17, 18, 19, 20, 21, 22, 23].includes(expectedMigrations)) fail("the migration count must be 17, 18, 19, 20, 21, 22, or 23 for the local catalog runtime");

function fail(message) {
  console.error(`M09 local preflight failed: ${message}`);
  process.exit(1);
}

const target = process.env.M09_IMPORT_SUPABASE_URL;
if (target !== expectedApi) fail(`M09_IMPORT_SUPABASE_URL must equal ${expectedApi}`);
if (process.env.M09_IMPORT_DOCKER_PROJECT !== expectedProject) fail(`M09_IMPORT_DOCKER_PROJECT must equal ${expectedProject}`);

let containers;
try {
  containers = execFileSync("docker", ["ps", "--filter", `name=supabase_db_${expectedProject}`, "--format", "{{.Names}}"], { encoding: "utf8" }).trim().split(/\r?\n/).filter(Boolean);
} catch {
  fail("Docker Desktop is unavailable; refusing to write");
}
if (containers.length !== 1 || containers[0] !== `supabase_db_${expectedProject}`) fail("the expected local database container is not uniquely running");

let composeProject;
try {
  composeProject = execFileSync("docker", ["inspect", "--format", "{{ index .Config.Labels \"com.docker.compose.project\" }}", containers[0]], { encoding: "utf8" }).trim();
} catch {
  fail("could not verify the local Docker project identity; refusing to write");
}
if (composeProject !== expectedProject) fail(`expected Docker project ${expectedProject}; found ${composeProject || "unset"}`);

let identity;
try {
  identity = execFileSync("docker", ["exec", containers[0], "psql", "-U", "postgres", "-d", "postgres", "-At", "-F", "|", "-c", "select current_database(), (select count(*) from supabase_migrations.schema_migrations)"], { encoding: "utf8" }).trim();
} catch {
  fail("could not read local database identity; refusing to write");
}
const [database, migrationCount] = identity.split("|");
if (database !== "postgres" || Number(migrationCount) !== expectedMigrations) fail(`unexpected local database identity (database=${database}, migrations=${migrationCount})`);

let apiResponse;
try {
  apiResponse = await fetch(`${expectedApi}/auth/v1/health`, { signal: AbortSignal.timeout(5000) });
} catch {
  fail("the expected local API is unavailable; refusing to write");
}
if (!apiResponse.ok) fail(`local API health check returned ${apiResponse.status}`);

console.log(JSON.stringify({ project: composeProject, api: expectedApi, database, migrations: Number(migrationCount), apiStatus: apiResponse.status, writable: true }, null, 2));
