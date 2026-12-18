import test from "node:test";
import assert from "node:assert/strict";
import {translateAdmin,countryDisplayName} from "../../src/lib/admin/admin-translations.ts";
import {formatAdminDate,DEFAULT_PREFERENCES} from "../../src/lib/admin/preferences-model.ts";
import {readFileSync} from "node:fs";

test("admin labels support each interface language and preserve unknown text",()=>{
  assert.equal(translateAdmin("bg","Клиенти"),"Клиенти");
  assert.equal(translateAdmin("en","Клиенти"),"Customers");
  assert.equal(translateAdmin("el","Клиенти"),"Πελάτες");
  assert.equal(translateAdmin("sr","Клиенти"),"Klijenti");
  assert.equal(translateAdmin("en","Customer supplied text"),"Customer supplied text");
  assert.equal(translateAdmin("en","toString"),"toString");
});
test("country display and date formatting are independent of stored values",()=>{
  assert.equal(countryDisplayName("en","BG","България"),"Bulgaria");
  assert.equal(countryDisplayName("bg","BG","България"),"България");
  assert.equal(countryDisplayName("en","","Custom"),"Custom");
  assert.equal(formatAdminDate(null,DEFAULT_PREFERENCES,"en"),"No data");
  assert.notEqual(formatAdminDate("2026-12-18T10:00:00Z",DEFAULT_PREFERENCES,"en"),formatAdminDate("2026-12-18T10:00:00Z",DEFAULT_PREFERENCES,"bg"));
});
test("language switch saves a validated preference without revalidating the dashboard",()=>{
  const route=readFileSync("src/app/api/admin/locale/route.ts","utf8");
  const shell=readFileSync("src/app/admin/admin-shell-client.tsx","utf8");
  const context=readFileSync("src/lib/admin/admin-locale-context.tsx","utf8");
  const dashboard=readFileSync("src/app/admin/page.tsx","utf8");
  assert.match(route,/parseStaffLocale/);
  assert.match(route,/httpOnly:true/);
  assert.match(shell,/changeLocale\(code\)/);
  assert.match(context,/pathname!=="\/admin"/);
  assert.match(dashboard,/<AdminText/);
});
