import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

const source = (path: string) => readFileSync(path, "utf8");

test("Admin language selector delegates to locale context", () => {
  const header = source("src/app/admin/header-tools.tsx");
  const context = source("src/lib/admin/admin-locale-context.tsx");
  assert.match(header, /changeLocale\(e\.target\.value\)/);
  assert.match(context, /fetch\("\/api\/admin\/locale"/);
  assert.ok(context.includes('pathname!=="/admin"'));
});

test("Project delivery uses the selected local asset and logo", () => {
  const projects = source("src/components/projects/projects-experience.tsx");
  const truck = source("src/components/projects/project-truck-image.tsx");
  assert.match(projects, /"delivery-livery-v3"/);
  assert.match(projects, /<ProjectTruckImage/);
  assert.match(truck, /\/images\/brand\/logo-master\.svg/);
  assert.ok(statSync("public/images/projects-editorial/project-delivery-livery-v3.webp").size > 1000);
});

test("Both catalogue collections use the shared view", () => {
  const collections = source("src/components/catalog/public-catalog-collections.tsx");
  const category = collections.split("function CategoryCollection(")[1]?.split("function MachineCollection(")[0];
  const machine = collections.split("function MachineCollection(")[1];
  assert.ok(category);
  assert.ok(machine);
  assert.match(category, /<PublicCatalogView/);
  assert.match(machine, /<PublicCatalogView/);
});

test("Home cloud media is deferred", () => {
  const pages = source("src/components/site/pages.tsx");
  const deferred = source("src/components/catalog/deferred-cloud-collection.tsx");
  assert.match(pages, /<Suspense fallback=\{null\}><HomeCloudFeatured/);
  assert.match(deferred, /readBatchedCover\(id\)/);
});