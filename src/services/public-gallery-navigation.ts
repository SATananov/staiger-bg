/** Pure helpers for public gallery navigation and local thumbnail-rail alignment. */
export function nextGalleryIndex(index: number, step: number, count: number): number {
  if (!Number.isInteger(count) || count <= 1) return 0;
  return ((index + step) % count + count) % count;
}

export function galleryThumbnailScrollDelta(viewportLeft: number, viewportWidth: number, itemLeft: number, itemRight: number): number {
  if (viewportWidth <= 0) return 0;
  if (itemLeft < viewportLeft) return itemLeft - viewportLeft;
  const viewportRight = viewportLeft + viewportWidth;
  return itemRight > viewportRight ? itemRight - viewportRight : 0;
}
