import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const mapping = JSON.parse(
  await readFile(new URL("../supabase/mappings/M09_SOURCE_TO_APP_MAPPING.json", import.meta.url), "utf8"),
);
assert.equal(mapping.trusted_source.checkpoint_sha256, "3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d");
assert.equal(mapping.coverage.m09_relational_tables, 36);
assert.equal(mapping.coverage.mapped_source_entities, 36);
assert.equal(mapping.coverage.direct_jsonl_entities, 35);
assert.equal(mapping.coverage.derived_entities, 1);
assert.equal(mapping.coverage.direct_jsonl_records, 63383);
assert.equal(mapping.entities.length, 36);
assert.ok(mapping.entities.every((entry) => entry.safe_ingest_destination === "private.import_record_provenance"));
assert.ok(mapping.entities.every((entry) => entry.import_status === "not_imported"));
assert.ok(mapping.entities.every((entry) => entry.publication === "prohibited until independent review and explicit approval"));
assert.ok(mapping.entities.every((entry) => entry.identity_merge === "prohibited without confirmed physical evidence"));
assert.equal(new Set(mapping.entities.map((entry) => entry.source_entity)).size, 36);
console.log("M09 mapping coverage PASS: 36 entities, 63,383 source rows retained by contract, 0 imported.");
