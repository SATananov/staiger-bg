import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import type { EquipmentCategory, CatalogKind } from "../../src/types/equipment.ts";
import { homeCategoryTeasers, homeCoverCandidates, homeEditorialCover, homeServiceImage, homeTaskSlugs } from "../../src/services/industrial-home.ts";

const category = (slug: string, kind: CatalogKind = "sales"): EquipmentCategory => ({
  id: slug, slug, name: slug, kind, gallery: [{src:"/verified.jpg",alt:"Real listing image"}],
});
const source = (path: string) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const assetExists = (path: string) => existsSync(new URL("../../public" + path, import.meta.url));

test("homepage editorial categories use only existing same-kind categories and never mutate catalog records", () => {
  const values = ["unknown", "mobile-cranes", "truck-mounted-platforms", "scissor-lifts", "self-propelled-boom-lifts", "excavators"].map(slug => category(slug));
  const input = [...values, category("telehandlers","rentals")], before = JSON.stringify(input);
  const teasers = homeCategoryTeasers(input,"sales");
  assert.equal(teasers.length,4);
  assert.deepEqual(teasers.map(c => c.slug), ["mobile-cranes","self-propelled-boom-lifts","scissor-lifts","excavators"]);
  assert.ok(teasers.every(c => c.gallery?.[0].demo && assetExists(c.gallery[0].src)));
  assert.equal(JSON.stringify(input), before);
  assert.deepEqual(homeCategoryTeasers([],"sales"),[]);
  assert.deepEqual(homeCategoryTeasers([category("unknown")],"sales"),[category("unknown")]);
});

test("mapped editorial covers suppress only their own deferred cover requests", () => {
  const cats = [category("mobile-cranes"),category("unknown"),category("mobile-cranes","rentals")];
  const candidates = {"sales:mobile-cranes":["a"],"sales:unknown":["b"],"rentals:mobile-cranes":["c"]};
  assert.deepEqual(homeCoverCandidates(candidates,cats),{"sales:unknown":["b"]});
  assert.equal(Object.keys(candidates).length,3);
  assert.equal(homeEditorialCover("__proto__"),undefined);
  assert.equal(homeEditorialCover("unknown"),undefined);
});

test("task options have existing imagery and are catalog category parameters, not invented listings", () => {
  assert.equal(new Set(homeTaskSlugs).size,4);
  for (const slug of homeTaskSlugs) {
    const path = homeEditorialCover(slug);
    assert.ok(path && assetExists(path));
    assert.ok(source("src/data/categories.ts").includes('"' + slug + '"'));
  }
  const finder = source("src/components/site/home-finder.tsx");
  assert.match(finder,/type="radio" name="category" value=\{slug\}/);
  assert.match(finder,/name="q"/);
  assert.match(finder,/type="radio" name="category" value=""/);
});

test("services use three distinct existing context images and empty home inventory does not produce false offers", () => {
  const images = ["service","mobile-service","transport"].map(homeServiceImage);
  assert.equal(new Set(images).size,3);
  assert.ok(images.every(assetExists));
  const home = source("src/components/site/pages.tsx").split("async function HomePageContent(")[1].split("export function HomePage(")[0];
  assert.match(home,/featuredMachines.length>0&&<section/);
  assert.match(home,/readEnabledCloudNavigation\(locale\)/);
  assert.ok(home.includes("visualCopy[locale].representative"));
});

test("hero motion is finite, pauses with the existing controls and respects reduced motion", () => {
  const hero = source("src/components/site/hero-slider.tsx"), css = source("src/components/site/industrial-home.module.css");
  assert.match(hero,/data-motion=\{paused\|\|hovered\|\|focused\?"paused":"playing"\}/);
  assert.match(css,/animation: industrialPan 7s ease-out both/);
  assert.match(css,/animation-play-state: paused/);
  assert.match(css,/prefers-reduced-motion: reduce/);
});


test("localized hero titles fit the copy container without splitting words, and only the sales slogan is oversized", () => {
  const hero = source("src/components/site/hero-slider.tsx"), css = source("src/components/site/industrial-home.module.css");
  assert.match(hero,/data-slide=\{key\}/);
  assert.match(css,/container-type: inline-size/);
  assert.match(css,/font-size: clamp\(1.6rem, 9.3cqi, 4.65rem\)/);
  assert.match(css,/overflow-wrap: normal;\s*word-break: normal;\s*hyphens: none/);
  assert.match(css,/\.hero\[data-slide="sales"\][^{}]+\{[^}]+12cqi/);
  assert.doesNotMatch(css,/max-width: 12ch/);
  assert.match(css,/\.hero\[data-slide="transport"\][^{}]+\{ object-position: 25% center/);
});
