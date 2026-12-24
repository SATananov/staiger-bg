import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
const read=(p:string)=>readFileSync(new URL("../../"+p,import.meta.url),"utf8");
test("projects retain published content and showcase photos",()=>{
 assert.match(read("src/app/[locale]/projects/page.tsx"),/publishedPage\("projects",locale\)/);
 const source=read("src/components/projects/projects-experience.tsx");
 for(const value of ["public-showcase-photos?page=projects","projects-hero","showModal","ArrowLeft","ArrowRight","content.sections"])assert.ok(source.includes(value),value);
 for(const locale of ["bg","en","el","sr"])assert.ok(source.includes(locale+":{gallery:"));
});
test("projects illustrations are bundled and labeled",()=>{
 for(const name of ["hero","facade","warehouse","delivery"])
  assert.ok(existsSync(new URL("../../public/images/projects-editorial/project-"+name+".webp",import.meta.url)));
 assert.match(read("src/components/projects/projects-experience.tsx"),/illustrative/);
});
