import assert from "node:assert/strict";
import test from "node:test";
import { getLiveLogoStyle, getRendererCanvasDimensions } from "../../src/app/admin/workspace/media-studio/live-preview.ts";

test("live logo geometry follows renderer width, opacity and both image-relative margins", () => {
  assert.deepEqual(getLiveLogoStyle({ logoWidthPercent: 18, opacityPercent: 80, marginPercent: 3 }, { width: 1600, height: 1200 }), {
    width: "18%", opacity: 0.8, top: "3%", right: "3%",
  });
  assert.deepEqual(getLiveLogoStyle({ logoWidthPercent: 8, opacityPercent: 30, marginPercent: 1 }, { width: 1600, height: 1200 }), {
    width: "8%", opacity: 0.3, top: "1%", right: "1%",
  });
});

test("renderer-fit geometry handles landscape, portrait and square source canvases", () => {
  assert.deepEqual(getRendererCanvasDimensions(3000, 2000), { width: 1600, height: 1067 });
  assert.deepEqual(getRendererCanvasDimensions(2000, 3000), { width: 800, height: 1200 });
  assert.deepEqual(getRendererCanvasDimensions(2000, 2000), { width: 1200, height: 1200 });
  assert.deepEqual(getRendererCanvasDimensions(320, 240), { width: 320, height: 240 });
});

test("logo overlay percentages encode the server renderer's rounded pixel geometry", () => {
  const settings = { logoWidthPercent: 19, opacityPercent: 65, marginPercent: 4 };
  for (const canvas of [{ width: 1600, height: 1067 }, { width: 800, height: 1200 }, { width: 1200, height: 1200 }]) {
    const style = getLiveLogoStyle(settings, canvas);
    const expectedWidth = Math.max(1, Math.round(canvas.width * settings.logoWidthPercent / 100));
    const expectedX = Math.round(canvas.width * settings.marginPercent / 100);
    const expectedY = Math.round(canvas.height * settings.marginPercent / 100);
    assert.equal(Math.round(Number.parseFloat(style.width) * canvas.width / 100), expectedWidth);
    assert.equal(Math.round(Number.parseFloat(style.right) * canvas.width / 100), expectedX);
    assert.equal(Math.round(Number.parseFloat(style.top) * canvas.height / 100), expectedY);
    assert.equal(style.opacity, settings.opacityPercent / 100);
  }
});
