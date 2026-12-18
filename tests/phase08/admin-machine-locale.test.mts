import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {translateAdmin} from "../../src/lib/admin/admin-translations.ts";

test("machine interface labels have translations for each supported language",()=>{
  for(const label of ["Нова машина","Технически характеристики","Поверителен сериен номер","Запази чернова","История и произход"]){
    for(const locale of ["en","el","sr"] as const)assert.notEqual(translateAdmin(locale,label),label);
  }
});
test("machine forms keep stable submitted values and localize their labels",()=>{
  const page=readFileSync("src/app/admin/workspace/machines/new/page.tsx","utf8");
  assert.match(page,/<AdminOption value="operational" text="Работоспособна"/);
  assert.match(page,/name="catalogNumber"/);
  assert.match(page,/name="title"/);
});
