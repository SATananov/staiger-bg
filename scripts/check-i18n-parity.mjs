import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const projectRoot = resolve(import.meta.dirname, "..");

function loadTypedModule(relativePath) {
  const source = readFileSync(resolve(projectRoot, relativePath), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const commonJsModule = { exports: {} };
  runInNewContext(output, { exports: commonJsModule.exports, module: commonJsModule });
  return commonJsModule.exports;
}

function shape(value) {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape(value[key])]));
  }
  return typeof value;
}

const locales = ["bg", "en", "el", "sr"];
const { getDictionary, getLocalizedHref } = loadTypedModule("src/lib/i18n.ts");
const canonicalShape = JSON.stringify(shape(getDictionary("bg")));
for (const locale of locales) {
  const dictionary = getDictionary(locale);
  if (JSON.stringify(shape(dictionary)) !== canonicalShape) {
    throw new Error(`Translation key parity failed for ${locale}`);
  }
  const flattened = [];
  const visit = (value, path = "") => {
    for (const [key, child] of Object.entries(value)) {
      const current = path ? `${path}.${key}` : key;
      if (Array.isArray(child)) {
        child.forEach((entry, index) => {
          if (typeof entry !== "string" || !entry.trim()) throw new Error(`Missing translation: ${locale}.${current}[${index}]`);
        });
      } else if (child && typeof child === "object") visit(child, current);
      else if (typeof child !== "string" || !child.trim()) throw new Error(`Missing translation: ${locale}.${current}`);
      flattened.push(current);
    }
  };
  visit(dictionary);
  if (flattened.length < 80) throw new Error(`Unexpectedly small dictionary for ${locale}: ${flattened.length}`);
}

const { rentalCategories, salesCategories, localizeCategory } = loadTypedModule("src/data/categories.ts");
const categories = [...rentalCategories, ...salesCategories];
for (const locale of locales) {
  for (const category of categories) {
    const translated = localizeCategory(category, locale).name;
    if (!translated || !translated.trim()) throw new Error(`Missing ${locale} category translation: ${category.slug}`);
  }
}

const languageSwitchChecks = [
  ["en", "/bg/rentals", "", "", "/en/rentals"],
  ["el", "/bg/rentals/category/mobile-cranes", "?sort=newest", "#specs", "/el/rentals/category/mobile-cranes?sort=newest#specs"],
  ["sr", "/en/sales/category/trucks", "?q=Man%20TGX", "", "/sr/sales/category/trucks?q=Man%20TGX"],
];
for (const [locale, pathname, search, hash, expected] of languageSwitchChecks) {
  const actual = getLocalizedHref(locale, pathname, search, hash);
  if (actual !== expected) throw new Error(`Locale route preservation failed: ${actual} !== ${expected}`);
}

console.log(JSON.stringify({ status: "PASS", locales, dictionary_sections_per_locale: Object.keys(getDictionary("bg")).length, category_names_checked: categories.length * locales.length, language_switch_route_cases: languageSwitchChecks.length }, null, 2));
