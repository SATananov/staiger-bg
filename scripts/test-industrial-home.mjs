import test from "node:test";
import assert from "node:assert/strict";
import { INITIAL_HERO_SECTION, HERO_SECTIONS, heroCanAdvance, wrapHeroIndex } from "../src/services/legacy-catalog/hero-model.ts";
import { HOME_BLOCKS, homeSectionOrder } from "../src/lib/site-content/home-layout.ts";
import { locales } from "../src/config/locales.ts";
import { getDictionary } from "../src/lib/i18n.ts";

test("rentals are the first hero slide and navigation wraps", () => {
  assert.equal(INITIAL_HERO_SECTION, "rentals");
  assert.equal(HERO_SECTIONS[0], INITIAL_HERO_SECTION);
  assert.equal(wrapHeroIndex(-1), HERO_SECTIONS.length - 1);
});
test("motion preferences and interaction stop automatic slides", () => {
  const idle = {paused:false, hovered:false, focused:false, reducedMotion:false, hidden:false, dialogOpen:false};
  assert.equal(heroCanAdvance(idle), true);
  for (const key of Object.keys(idle)) assert.equal(heroCanAdvance({...idle,[key]:true}), false);
});
test("published section ordering remains supported", () => {
  assert.deepEqual(homeSectionOrder(null), HOME_BLOCKS);
  const custom = [...HOME_BLOCKS].reverse();
  assert.deepEqual(homeSectionOrder({sectionOrder:custom}), custom);
  assert.deepEqual(homeSectionOrder({sectionOrder:["rentals"]}), HOME_BLOCKS);
});
test("rental and sales labels exist in all four languages", () => {
  for (const locale of locales) {
    const t = getDictionary(locale);
    assert.ok(t.actions.rentals && t.labels.salesTitle && t.labels.rentalsTitle);
  }
});

test("about image uses published office photo and falls back on failure", async () => {
  const {homeAboutPhotoSource, HOME_ABOUT_FALLBACK} = await import("../src/lib/site-content/home-presentation.ts");
  assert.equal(HOME_ABOUT_FALLBACK, "/images/about-editorial/about-diverse-hero.webp");
  assert.equal(homeAboutPhotoSource(false,false), HOME_ABOUT_FALLBACK);
  assert.equal(homeAboutPhotoSource(true,false), "/api/public-about-photos?slot=office");
  assert.equal(homeAboutPhotoSource(true,true), HOME_ABOUT_FALLBACK);
});
test("contact telephone links retain the international prefix", async () => {
  const {homePhoneHref} = await import("../src/lib/site-content/home-presentation.ts");
  assert.equal(homePhoneHref("+359 888 840682"), "tel:+359888840682");
  assert.equal(homePhoneHref("+359 888 921063"), "tel:+359888921063");
  assert.equal(homePhoneHref("+359 884 517193"), "tel:+359884517193");
  for (const locale of locales) {
    const t=getDictionary(locale);
    assert.ok(t.contact.rentals && t.contact.sales && t.contact.service && t.actions.contact);
  }
});

test("holiday bursts stay in the illustration and respect motion and toggle settings", async () => {
  const {readFile} = await import("node:fs/promises");
  const read = path => readFile(new URL(path, import.meta.url), "utf8");
  const component = await read("../src/components/holiday/holiday-experience.tsx");
  const burst = await read("../src/components/holiday/holiday-celebration.module.css");
  assert.match(component, /className=\{styles\.artWrap\}[^\n]*fireworks&&!muted&&<HolidayCelebration\/>/);
  assert.match(burst, /\.atmosphere\s*\{[^}]*height:\s*32%[^}]*overflow:\s*hidden/s);
  assert.match(burst, /prefers-reduced-motion:\s*reduce[^]*\.atmosphere\s*\{\s*display:\s*none/);
});
