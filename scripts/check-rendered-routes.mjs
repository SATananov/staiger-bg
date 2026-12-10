import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const app = join(root, ".next", "server", "app");
assert.ok(existsSync(app), "Run a production build before rendered route checks");

const locales = {
  bg: { title: "Височина. Сила. Решения.", heroTitle: "Техника под наем", rentals: "Техника под наем", sales: "Техника за продажба", category: "Автокранове", about: "Според наличната историческа информация", code: "Български" },
  en: { title: "Height. Strength. Solutions.", heroTitle: "Rental equipment", rentals: "Rental equipment", sales: "Equipment for sale", category: "Mobile cranes", about: "According to the available historical information", code: "English" },
  el: { title: "Ύψος. Δύναμη. Λύσεις.", heroTitle: "Εξοπλισμός προς ενοικίαση", rentals: "Εξοπλισμός προς ενοικίαση", sales: "Εξοπλισμός προς πώληση", category: "Κινητοί γερανοί", about: "Σύμφωνα με τις διαθέσιμες ιστορικές πληροφορίες", code: "Ελληνικά" },
  sr: { title: "Visina. Snaga. Rešenja.", heroTitle: "Oprema za iznajmljivanje", rentals: "Oprema za iznajmljivanje", sales: "Oprema za prodaju", category: "Auto-dizalice", about: "Prema dostupnim istorijskim podacima", code: "Srpski" },
};
const page = (locale, route = "") => join(app, locale, `${route}.html`);
const get = (locale, route = "") => {
  const file = route ? page(locale, route) : join(app, `${locale}.html`);
  assert.ok(existsSync(file), `Missing rendered route ${locale}/${route}`);
  return readFileSync(file, "utf8");
};

for (const [locale, text] of Object.entries(locales)) {
  const home = get(locale);
  assert.ok(home.includes(`<html lang="${locale}"`), `Wrong html lang for ${locale}`);
  assert.ok(home.includes(text.title), `Missing localized title for ${locale}`);
  assert.ok(home.includes(`href="/${locale}/rentals"`), `Missing rental CTA for ${locale}`);
  assert.ok(home.includes(`aria-label="${text.code}"`), `Missing accessible locale name for ${locale}`);
  const heroStart = home.indexOf('class="hero-slider"');
  const heroEnd = home.indexOf("</section>", heroStart);
  const hero = home.slice(heroStart, heroEnd);
  assert.ok(heroStart >= 0 && heroEnd > heroStart, `Missing hero slider for ${locale}`);
  assert.ok(hero.includes(`<h1>${text.heroTitle}</h1>`), `Rental hero slide is not active first for ${locale}`);
  assert.ok(hero.includes(`href="/${locale}/rentals"`), `Primary hero CTA is not rentals for ${locale}`);
  const rentalSection = home.indexOf("section--rentals");
  const salesSection = home.indexOf("section--sales");
  assert.ok(rentalSection >= 0 && rentalSection < salesSection, `Rental categories do not precede sales for ${locale}`);
  const category = get(locale, "rentals/category/mobile-cranes");
  assert.ok(category.includes(text.category), `Category name is not localized for ${locale}`);
  const about = get(locale, "about");
  assert.ok(about.includes(text.about), `About page missing localized history for ${locale}`);
  for (const route of ["rentals", "sales", "contacts", "service", "service/mobile", "transport", "projects", "legal/privacy", "legal/terms"]) {
    const rendered = get(locale, route);
    assert.ok(rendered.includes(`<html lang="${locale}"`), `Wrong locale on ${locale}/${route}`);
  }
}

function htmlCount(dir) {
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, entry.name);
    if (entry.isDirectory()) count += htmlCount(file);
    else if (entry.isFile() && entry.name.endsWith(".html")) count += 1;
  }
  return count;
}
const renderedHtmlPages = htmlCount(app);
assert.ok(renderedHtmlPages >= 150, `Expected localized static routes; found ${renderedHtmlPages}`);
console.log(JSON.stringify({ status: "PASS", locales: Object.keys(locales), per_locale_routes_checked: 12, category_routes_checked: 4, rental_first_assertions: 8, rendered_html_pages: renderedHtmlPages }, null, 2));
