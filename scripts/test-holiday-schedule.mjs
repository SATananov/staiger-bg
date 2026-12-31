import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function loadTypeScript(path, dependencies = {}) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const js = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
  const exports = {};
  runInNewContext(js, {exports, require: name => {
    if (!(name in dependencies)) throw Error("Unexpected dependency: " + name);
    return dependencies[name];
  }});
  return exports;
}
const locales = loadTypeScript("../src/config/locales.ts");
const {defaultHoliday, validHoliday, holidayIsActive, sofiaDay} = loadTypeScript(
  "../src/lib/holiday/model.ts", {"@/config/locales": locales}
);
const legacy = {...defaultHoliday};
delete legacy.noEndDate;

test("existing scheduled settings remain valid and respect both dates", () => {
  assert.equal(validHoliday(legacy), true);
  assert.equal(holidayIsActive(legacy, "2026-12-23"), false);
  assert.equal(holidayIsActive(legacy, "2026-12-24"), true);
  assert.equal(holidayIsActive(legacy, "2027-01-10"), true);
  assert.equal(holidayIsActive(legacy, "2027-01-11"), false);
});
test("open-ended greeting respects start and manual disable", () => {
  const open = {...legacy, noEndDate:true, end:""};
  assert.equal(validHoliday(open), true);
  assert.equal(holidayIsActive(open, "2026-12-23"), false);
  assert.equal(holidayIsActive(open, "2035-02-01"), true);
  assert.equal(holidayIsActive({...open, enabled:false}, "2035-02-01"), false);
  assert.equal(validHoliday({...open, noEndDate:false}), false);
  assert.equal(validHoliday({...open, noEndDate:"true"}), false);
  assert.equal(validHoliday({...open, start:"2027-02-30"}), false);
});
test("all four translations are required and Sofia date is stable", () => {
  for (const locale of ["bg","en","el","sr"]) {
    assert.equal(validHoliday({...legacy, greeting:{...legacy.greeting,[locale]:""}}), false);
    assert.equal(validHoliday({...legacy, message:{...legacy.message,[locale]:""}}), false);
  }
  assert.equal(sofiaDay(new Date("2026-12-31T23:30:00Z")), "2027-01-01");
});
