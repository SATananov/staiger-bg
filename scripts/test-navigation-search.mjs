import test from "node:test";
import assert from "node:assert/strict";
import {findAdminNavigation} from "../src/lib/admin/navigation-search.ts";
const groups=[{label:"Уебсайт",items:[{label:"Страници",href:"/admin/workspace/pages"}],searchItems:[
 {label:"Меню и футър",href:"/admin/workspace/pages/navigation"},
 {label:"Празнична визия",href:"/admin/workspace/pages/holiday"},
 {label:"Библиотека със снимки",href:"/admin/workspace/pages/image-library"}
]},{label:"Документи и медии",items:[{label:"Технически документи",href:"/admin/workspace/documents"}]}];
for(const [query,path] of [
 ["Меню","/admin/workspace/pages/navigation"],["Навигация","/admin/workspace/pages/navigation"],
 ["Holiday","/admin/workspace/pages/holiday"],["Галерия","/admin/workspace/pages/image-library"],
 ["Документи","/admin/workspace/documents"],["Страници","/admin/workspace/pages"]
])test(query,()=>assert.ok(findAdminNavigation(groups,query).some(r=>r.item.href===path&&r.group)));
test("only supplied accessible entries are returned",()=>{
 assert.equal(findAdminNavigation([{label:"Уебсайт",items:[{label:"Страници",href:"/admin/workspace/pages"}]}],"Holiday").length,0);
 assert.equal(findAdminNavigation(groups," ").length,0);
});
