/** Presentation-only watermark: original and derivative bytes are never edited. */
export const MEDIA_WATERMARK = {
  src: "/images/brand/watermark.svg",
  alt: "",
  position: "top-right",
  opacity: 0.16,
  maximumWidthPercent: 12,
  pointerEvents: "none",
  avoidSubjectArea: true,
} as const;

export function watermarkPresentationStyle(): Record<string, string | number> {
  return {
    position: "absolute",
    top: "3%",
    right: "3%",
    width: `${MEDIA_WATERMARK.maximumWidthPercent}%`,
    opacity: MEDIA_WATERMARK.opacity,
    pointerEvents: MEDIA_WATERMARK.pointerEvents,
  };
}
