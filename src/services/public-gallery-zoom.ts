/** Pure, bounded zoom math for the public image viewer. */
export const MAX_GALLERY_ZOOM = 4;
export function clampGalleryZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  const bounded = Math.min(MAX_GALLERY_ZOOM, Math.max(1, value));
  return bounded < 1.001 ? 1 : bounded > MAX_GALLERY_ZOOM - 0.001 ? MAX_GALLERY_ZOOM : bounded;
}
export function wheelGalleryZoom(current: number, deltaY: number, deltaMode = 0): number {
  if (!Number.isFinite(deltaY)) return clampGalleryZoom(current);
  const pixels = deltaY * (deltaMode === 1 ? 16 : deltaMode === 2 ? 400 : 1);
  return clampGalleryZoom(current * Math.exp(-Math.max(-240, Math.min(240, pixels)) * 0.002));
}
type Rect = { left: number; top: number; width: number; height: number };
type Anchor = { x: number; y: number; u: number; v: number };
export function galleryZoomAnchor(rect: Rect, x: number, y: number): Anchor {
  const u = rect.width > 0 ? Math.max(0, Math.min(1, (x - rect.left) / rect.width)) : 0.5;
  const v = rect.height > 0 ? Math.max(0, Math.min(1, (y - rect.top) / rect.height)) : 0.5;
  return { x, y, u, v };
}
export function galleryZoomOffset(rect: Rect, anchor: Anchor): { x: number; y: number } {
  return { x: rect.left + anchor.u * rect.width - anchor.x, y: rect.top + anchor.v * rect.height - anchor.y };
}
