import assert from "node:assert/strict";
import { test } from "node:test";
import { assertM09LocalRuntime, M09_ARCHIVE_SHA256, M09_PILOT_LISTINGS, loadM09Pilot } from "../../src/services/legacy-import/m09-pilot.ts";

test("M09 pilot loads separate provisional rental and sale records with source media and normalized values", async () => {
  const plan = await loadM09Pilot();
  assert.equal(plan.listings.length, 2);
  assert.equal(plan.unresolved, 0);
  assert.deepEqual(plan.listings.map((item) => item.source.listing_id), [...M09_PILOT_LISTINGS]);
  assert.deepEqual(new Set(plan.listings.map((item) => item.source.direction)), new Set(["rent", "sale"]));
  assert.ok(plan.listings.every((item) => item.source.source_payload.identity_status === "provisional"));
  assert.ok(plan.listings.every((item) => item.category.slug === "mobile-cranes"));
  assert.ok(plan.listings.every((item) => item.specifications.length === 4));
  assert.ok(plan.listings.every((item) => {
    const images = item.media.filter((media) => media.reference.reference_kind === "image");
    return images.length >= 1 && new Set(images.map((media) => media.asset.media_asset_id)).size === images.length;
  }));
  assert.ok(plan.listings.every((item) => item.media.filter((media) => media.reference.reference_kind === "pdf").length === 1));
  assert.equal(plan.listings.flatMap((item) => item.specifications).filter((spec) => spec.normalized?.status === "normalized").length, 8);
  assert.equal(plan.listings[0].specifications[0].source.original_value, "40000 кг.");
  assert.equal(plan.listings[0].specifications[0].normalized?.value_numeric, "40000");
  assert.match(M09_ARCHIVE_SHA256, /^[0-9a-f]{64}$/);
});

test("M09 import guard rejects hosted runtime configuration", () => {
  const original = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, supabaseUrl: process.env.SUPABASE_URL,
    target: process.env.M09_IMPORT_SUPABASE_URL, project: process.env.M09_IMPORT_DOCKER_PROJECT, key: process.env.M09_IMPORT_LOCAL_SERVICE_ROLE_KEY };
  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.M09_IMPORT_SUPABASE_URL = "http://127.0.0.1:56321";
    process.env.M09_IMPORT_DOCKER_PROJECT = "staiger-bg-phase08-local";
    process.env.M09_IMPORT_LOCAL_SERVICE_ROLE_KEY = "local-only-test-key";
    assert.throws(assertM09LocalRuntime, /local_import_environment_mismatch/);
  } finally {
    for (const [key, value] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: original.url, SUPABASE_URL: original.supabaseUrl,
      M09_IMPORT_SUPABASE_URL: original.target, M09_IMPORT_DOCKER_PROJECT: original.project, M09_IMPORT_LOCAL_SERVICE_ROLE_KEY: original.key })) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
