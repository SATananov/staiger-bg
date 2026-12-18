import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { translatedNames } from "../../src/data/categories.ts";
import { machineLabel } from "../../src/app/admin/workspace/machines/labels.ts";
import { translateAdmin } from "../../src/lib/admin/admin-translations.ts";

test("catalogue category names exist in all four interface languages", () => {
  for (const slug of ["truck-mounted-platforms","scissor-lifts","self-propelled-boom-lifts"]) {
    for (const locale of ["bg","en","el","sr"] as const) assert.ok(translatedNames[slug]?.[locale]);
    assert.notEqual(translatedNames[slug]?.en, translatedNames[slug]?.bg);
  }
});
test("availability and missing manufacturer/model labels translate", () => {
  assert.equal(translateAdmin("en",machineLabel("undetermined")),"Undetermined");
  assert.equal(translateAdmin("en",machineLabel("Undetermined")),"Undetermined");
  for (const locale of ["en","el","sr"] as const) {
    for (const label of ["Производителят не е посочен","Моделът не е посочен","Не е определено"])
      assert.notEqual(translateAdmin(locale,label),label);
  }
});
test("catalogue requests localized category labels without altering machine titles", async () => {
  const page=await readFile(new URL("../../src/app/admin/workspace/machines/page.tsx",import.meta.url),"utf8");
  assert.match(page,/category_id,locale,name/);
  assert.match(page,/translatedNames\[category\.slug\]/);
  assert.match(page,/title: titleName\.get\(machine\.id\) \?\? machine\.model/);
});
