import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { clampGalleryZoom, wheelGalleryZoom, galleryZoomAnchor, galleryZoomOffset } from "../../src/services/public-gallery-zoom.ts";
const source = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
test("zoom is bounded and wheel direction is reversible", () => {
  assert.equal(clampGalleryZoom(-5), 1); assert.equal(clampGalleryZoom(100), 4); assert.equal(clampGalleryZoom(NaN), 1);
  assert.ok(wheelGalleryZoom(1,-100)>1); assert.ok(wheelGalleryZoom(2,100)<2);
  assert.equal(wheelGalleryZoom(4,-100),4); assert.equal(wheelGalleryZoom(1,100),1);
  assert.ok(Math.abs(wheelGalleryZoom(wheelGalleryZoom(2,-100),100)-2)<1e-10);
});
test("wheel modes are normalized and invalid deltas are safe", () => {
  assert.equal(wheelGalleryZoom(2,-1,1),wheelGalleryZoom(2,-16,0));
  assert.equal(wheelGalleryZoom(2,-1,2),wheelGalleryZoom(2,-240,0));
  assert.equal(wheelGalleryZoom(2,NaN),2);
});
test("zoom preserves the selected point on the image and bounds outside anchors", () => {
  const anchor=galleryZoomAnchor({left:100,top:50,width:400,height:200},200,100);
  assert.deepEqual(anchor,{x:200,y:100,u:.25,v:.25});
  assert.deepEqual(galleryZoomOffset({left:100,top:50,width:800,height:400},anchor),{x:100,y:50});
  assert.equal(galleryZoomAnchor({left:100,top:50,width:400,height:200},0,999).u,0);
  assert.equal(galleryZoomAnchor({left:100,top:50,width:400,height:200},0,999).v,1);
});
test("native wheel listener is limited to the modal photo and cleans up", () => {
  const visual=source("src/components/shared/visuals.tsx");
  assert.match(visual,/stage.addEventListener\("wheel", onWheel, \{ passive: false \}\)/);
  assert.match(visual,/stage.removeEventListener\("wheel", onWheel\)/);
  assert.match(visual,/event.ctrlKey \|\| event.metaKey/);
  assert.match(visual,/event.preventDefault\(\);\s*changeZoom\(wheelGalleryZoom/);
  assert.match(visual,/stage.scrollLeft \+= offset.x/); assert.match(visual,/stage.scrollTop \+= offset.y/);
});
test("image changes and closure reset zoom, controls retain accessibility", () => {
  const visual=source("src/components/shared/visuals.tsx");
  assert.match(visual,/function close\(\)[\s\S]*?resetZoom\(\)/);
  assert.match(visual,/function choose\(i: number\)[\s\S]*?resetZoom\(\)/);
  assert.match(visual,/function move\(step: number\)[\s\S]*?resetZoom\(\)/);
  assert.match(visual,/aria-label=\{zoomOutLabel\}/); assert.match(visual,/aria-label=\{labels.resetZoom\}/);
  assert.match(visual,/naturalWidth \/ image.naturalHeight/);
});
test("compact arrow appearance preserves the 44px target and modal uses scrollable image bounds", () => {
  const css=source("src/app/globals.css");
  assert.match(css,/#main-content \.gallery-inline-arrow\{[^}]*width:44px;height:44px/);
  assert.match(css,/\.gallery-inline-arrow::before\{[^}]*inset:7px/);
  assert.match(css,/\.gallery-inline-arrow svg\{width:17px;height:17px/);
  assert.match(css,/\.image-dialog \.gallery-stage\{[^}]*container-type:inline-size[^}]*overflow:auto/);
  assert.match(css,/\.image-dialog \.gallery-stage \.gallery-full-photo\{[^}]*max-height:none;min-width:0/);
});
