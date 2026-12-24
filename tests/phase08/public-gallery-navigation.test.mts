import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { nextGalleryIndex, galleryThumbnailScrollDelta } from "../../src/services/public-gallery-navigation.ts";
const visual = readFileSync(new URL("../../src/components/shared/visuals.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");

test("gallery navigation wraps in both directions and handles empty/single galleries", () => {
  assert.equal(nextGalleryIndex(0, -1, 17), 16);
  assert.equal(nextGalleryIndex(16, 1, 17), 0);
  assert.equal(nextGalleryIndex(4, 1, 17), 5);
  assert.equal(nextGalleryIndex(4, -1, 17), 3);
  assert.equal(nextGalleryIndex(0, -1, 0), 0);
  assert.equal(nextGalleryIndex(0, 1, 1), 0);
});
test("thumbnail rail only moves as far as necessary", () => {
  assert.equal(galleryThumbnailScrollDelta(100, 300, 150, 230), 0);
  assert.equal(galleryThumbnailScrollDelta(100, 300, 70, 150), -30);
  assert.equal(galleryThumbnailScrollDelta(100, 300, 370, 450), 50);
  assert.equal(galleryThumbnailScrollDelta(100, 0, 70, 150), 0);
});
test("inline arrows are sibling buttons outside the enlargement trigger and share the selected index", () => {
  const stage = visual.slice(visual.indexOf("<div className={`visual-inline-stage"), visual.indexOf("{!opened && <GalleryThumbnails"));
  assert.match(stage, /<button ref=\{trigger\}[\s\S]*?<\/button>\}\s*\{orderedImages.length > 1 && <>/);
  assert.match(stage, /gallery-inline-arrow--previous.*?aria-label=\{labels.previousImage\}.*?onClick=\{\(\) => move\(-1\)\}/);
  assert.match(stage, /gallery-inline-arrow--next.*?aria-label=\{labels.nextImage\}.*?onClick=\{\(\) => move\(1\)\}/);
  assert.match(stage, /ArrowLeft/); assert.match(stage, /ArrowRight/);
  assert.match(visual, /nextGalleryIndex\(value, step, orderedImages.length\)/);
});
test("active thumbnail is followed in the inline rail and modal without scrolling the page", () => {
  assert.match(visual, /opened \? dialogThumbs.current : inlineThumbs.current/);
  assert.match(visual, /rail.scrollLeft \+= delta/);
  assert.doesNotMatch(visual, /scrollIntoView\(/);
  assert.match(visual, /<GalleryThumbnails ref=\{inlineThumbs\}/);
  assert.match(visual, /<GalleryThumbnails ref=\{dialogThumbs\}[^>]*inDialog/);
  assert.match(visual, /function GalleryThumbnails\([\s\S]*?<div ref=\{ref\}/);
  assert.match(visual, /onClick=\{\(\) => onChoose\(i\)\}/);
  assert.doesNotMatch(visual, /const thumbs =|thumbs\((?:true|false)\)/);
});
test("public arrows stay visible, have touch-sized targets and preserve existing watermark logic", () => {
  assert.match(css, /#main-content \.gallery-inline-arrow\{[^}]*width:44px;height:44px/);
  assert.match(css, /#main-content \.gallery-inline-arrow:focus-visible/);
  assert.match(visual, /shouldUsePublicWatermark\(current, watermark\)/);
  assert.match(visual, /failed \? <BrandPlaceholder/);
});
