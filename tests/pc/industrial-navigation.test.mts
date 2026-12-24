import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { industrialNavigation, navigationActive, navigationCategories, navigationCategoryGroups, navigationCategoryHref, type NavigationCategory } from "../../src/services/industrial-navigation.ts";

const category = (slug: string): NavigationCategory => ({id:slug,slug,name:slug});
const source = (path: string) => readFileSync(new URL("../../"+path,import.meta.url),"utf8");

test("industrial header keeps all localized routes with sales before rentals", () => {
  assert.deepEqual(industrialNavigation.map(item => item.key),["home","sales","rentals","service","transport","projects","about","contacts"]);
  for (const locale of ["bg","en","el","sr"] as const) {
    for (const kind of ["sales","rentals"] as const) {
      assert.equal(navigationCategoryHref(locale,kind,"mobile-cranes"),`/${locale}/${kind}/category/mobile-cranes`);
      assert.ok(navigationActive(`/${locale}/${kind}/category/mobile-cranes`,locale,`/${kind}`));
      assert.ok(!navigationActive(`/${locale}/${kind}-other`,locale,`/${kind}`));
    }
    assert.ok(navigationActive(`/${locale}/`,locale,""));
    assert.ok(!navigationActive(`/${locale}/sales`,locale,""));
    assert.ok(!navigationActive("/not-"+locale+"/sales",locale,"/sales"));
  }
});

test("explicit cloud categories, including empty lists, never fall back to local data", () => {
  const local = [category("mobile-cranes")];
  const cloud = {sales:[], rentals:[category("scissor-lifts")]};
  let calls = 0;
  const fallback = () => { calls++; return local; };
  assert.deepEqual(navigationCategories(cloud,"sales",fallback),[]);
  assert.deepEqual(navigationCategories(cloud,"rentals",fallback),cloud.rentals);
  assert.equal(calls,0);
  assert.deepEqual(navigationCategories(undefined,"sales",fallback),local);
  assert.equal(calls,1);
});

test("mega menu uses at most four verified editorial assets and retains every other category", () => {
  const list = ["unknown","mobile-cranes","truck-mounted-platforms","self-propelled-boom-lifts","scissor-lifts","excavators","other"].map(category);
  const before = JSON.stringify(list);
  const result = navigationCategoryGroups(list,"sales");
  assert.equal(result.featured.length,4);
  assert.deepEqual(result.remaining.map(c=>c.slug),["unknown","truck-mounted-platforms","other"]);
  assert.equal(new Set([...result.featured.map(c=>c.category.id),...result.remaining.map(c=>c.id)]).size,list.length);
  assert.ok(result.featured.every(c => existsSync(new URL("../../public"+c.image,import.meta.url))));
  assert.equal(JSON.stringify(list),before);
  assert.deepEqual(navigationCategoryGroups([],"rentals"),{featured:[],remaining:[]});
});

test("desktop and mobile menu retain accessible disclosure, dismissal and real category links", () => {
  for (const name of ["site/desktop-navigation.tsx","site/navigation.tsx"]) {
    const component = source("src/components/"+name);
    assert.match(component,/aria-expanded=/);
    assert.match(component,/aria-controls=/);
    assert.match(component,/Escape/);
    assert.match(component,/\.focus\(\)/);
    assert.match(component,/pointerdown/);
    assert.match(component,/removeEventListener\("pointerdown"/);
    assert.match(component,/navigationCategoryHref\(locale,kind,category.slug\)/);
    assert.match(component,/prefetch=\{false\}/);
    assert.match(component,/navigationCategories\(categories,\s*kind,/);
    assert.match(component,/aria-current=/);
  }
  const desktop=source("src/components/site/desktop-navigation.tsx");
  assert.match(desktop,/disclosure\?\.path === pathname/);
  assert.match(desktop,/groups\.remaining\.map/);
  assert.match(desktop,/groups\.featured\.map/);
  assert.match(source("src/components/site/navigation.tsx"),/openPath===pathname/);
});

test("public header retains localized contacts and existing lightweight navigation reads", () => {
  const shell=source("src/components/site/site-shell.tsx"), css=source("src/components/site/industrial-navigation.module.css");
  assert.match(shell,/readEnabledCloudNavigation\(locale\)/);
  assert.match(shell,/snapshot=cloud\?null:await readLegacyCatalog\(\)/);
  assert.match(shell,/contacts.salesPhone/);
  assert.match(shell,/contacts.rentalsPhone/);
  assert.match(shell,/LanguageSwitcher locale=\{locale\}/);
  assert.match(css,/top: calc\(-1 \* var\(--utility-height\)\)/);
  assert.match(css,/max-width: 1199px/);
  assert.match(css,/prefers-reduced-motion: reduce/);
  assert.match(css,/overscroll-behavior: contain/);
  assert.doesNotMatch(css,/\.admin/);
});

test("sales and rental mega menus use distinct existing editorial priorities without inventing categories", () => {
  const list = ["mobile-cranes","truck-mounted-platforms","self-propelled-boom-lifts","scissor-lifts","excavators","telehandlers"].map(category);
  const sales = navigationCategoryGroups(list,"sales"), rentals = navigationCategoryGroups(list,"rentals");
  assert.deepEqual(sales.featured.map(c=>c.category.slug),["mobile-cranes","self-propelled-boom-lifts","scissor-lifts","excavators"]);
  assert.deepEqual(rentals.featured.map(c=>c.category.slug),["truck-mounted-platforms","scissor-lifts","telehandlers","self-propelled-boom-lifts"]);
  assert.deepEqual(navigationCategoryGroups([category("unknown")],"sales"),{featured:[],remaining:[category("unknown")]});
  const css = source("src/components/site/industrial-navigation.module.css");
  assert.match(css,/max-height: min\(76dvh, calc\(100dvh - 150px\), 620px\)/);
  assert.match(css,/max-height: clamp\(100px, 18dvh, 160px\)/);
  assert.match(css,/justify-content: space-between/);
});
