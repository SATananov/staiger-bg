import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,statSync} from "node:fs";
test("project delivery uses the white cab and a scalable door logo",()=>{
 const source=readFileSync("src/components/projects/projects-experience.tsx","utf8");
 const image=readFileSync("src/components/projects/project-truck-image.tsx","utf8");
 assert.ok(source.includes('"delivery-livery-v3"'));
 assert.ok(source.includes("image.illustrative?<ProjectTruckImage"));
 assert.ok(image.includes("/images/brand/logo-master.svg"));
 assert.ok(statSync("public/images/projects-editorial/project-delivery-white.webp").size>1000);
});
