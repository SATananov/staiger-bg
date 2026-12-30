import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = (path: string) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");

test("V2 starts on sales and preloads its existing hero image", () => {
  const hero = source("src/components/site/hero-slider.tsx");
  assert.match(hero, /initialSlide = HERO_SECTIONS.indexOf\("sales"\)/);
  assert.match(hero, /useState\(initialSlide\)/);
  assert.match(hero, /fetchPriority=\{active===initialSlide\?"high":"auto"\}/);
});

test("V2 finder is immediately available and submits to the existing localized catalog", () => {
  const pages = source("src/components/site/pages.tsx").split("export function HomePage(")[1].split("async function CatalogPageContent")[0];
  const finder = source("src/components/site/home-finder.tsx");
  assert.ok(pages.indexOf("<HomeFinder") < pages.indexOf("<Suspense"));
  assert.match(finder, /method="get" action=\{hrefFor\(locale, kind === "sales" \? "\/sales" : "\/rentals"\)\}/);
  assert.match(finder, /name="q"/);
  for (const locale of ["bg", "en", "el", "sr"]) assert.ok(finder.includes(locale + ": { title:"));
});

test("V2 home teasers remain bounded and retain full catalog destinations", () => {
  const home = source("src/components/site/pages.tsx").split("async function HomePageContent(")[1].split("export function HomePage(")[0];
  assert.ok(home.includes("section--sales") && home.includes("section--rentals"));
  assert.match(home, /homeSectionOrder\(layout\?\.content\)/);
  assert.match(home, /order\.map\(key=>/);
  assert.match(home, /const sales=homeCategoryTeasers\(/);
  assert.match(home, /const rentals=homeCategoryTeasers\(/);
  assert.ok(home.includes('hrefFor(locale,"/sales")') && home.includes('hrefFor(locale,"/rentals")'));
  assert.ok(source("src/components/site/industrial-home.module.css").includes("prefers-reduced-motion"));
});
