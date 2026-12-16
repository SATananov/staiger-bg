"use client";

import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { normalizePublicVisualVariant, orderPublicVisuals, shouldUsePublicWatermark, type PublicVisual, type PublicWatermarkMode } from "@/services/public-visuals";

import { nextGalleryIndex, galleryThumbnailScrollDelta } from "@/services/public-gallery-navigation";
import { clampGalleryZoom, wheelGalleryZoom, galleryZoomAnchor, galleryZoomOffset, MAX_GALLERY_ZOOM } from "@/services/public-gallery-zoom";

export type Visual = PublicVisual & { alt: string; demo?: boolean; width?: number; height?: number };

export function Watermark() {
  return <span className="image-watermark" aria-hidden="true"><Image src="/images/brand/watermark.svg" alt="" width={640} height={150} unoptimized /></span>;
}

export function BrandPlaceholder({ className = "" }: { className?: string }) {
  return <div className={`brand-placeholder ${className}`}><Image src="/images/brand/logo-master.svg" alt="STAIGER BG" width={640} height={150} unoptimized /></div>;
}

const representative = { bg: "Представителна фотография", en: "Representative photograph", el: "Ενδεικτική φωτογραφία", sr: "Reprezentativna fotografija" } as const;

export function CategoryCover({ image }: { image?: Visual }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!image || failedSrc === image.src) return <BrandPlaceholder className="category-media" />;
  const watermark = shouldUsePublicWatermark(image, "auto");
  const variant = normalizePublicVisualVariant(image) ?? "default";
  return <div className="category-cover" data-public-visual-variant={variant} data-public-watermark={watermark ? "on" : "off"}>
    <Image src={image.src} alt={image.alt} fill sizes="(max-width: 600px) 50vw, (max-width: 1023px) 45vw, 25vw" unoptimized={image.src.endsWith(".svg") || image.src.startsWith("/api/legacy-catalog-image/") || image.src.startsWith("/api/public-catalog-media/")} className="visual-photo" onError={() => setFailedSrc(image.src)} />
    {watermark && <Watermark />}
  </div>;
}

// Render thumbnails through JSX, not a render-time helper closing over refs.
function GalleryThumbnails({ images, selected, label, onChoose, inDialog = false, ref }: {
  images: readonly Visual[];
  selected: number;
  label: string;
  onChoose: (index: number) => void;
  inDialog?: boolean;
  ref: Ref<HTMLDivElement>;
}) {
  if (images.length <= 1) return null;
  return <div ref={ref} className={`gallery-thumbs${inDialog ? " gallery-thumbs--dialog" : ""}`} aria-label={label}>
    {images.map((image, i) => <button key={`${image.src}-${i}`} type="button" aria-label={`${i + 1}: ${image.alt}`} aria-pressed={i === selected} onClick={() => onChoose(i)}><Image src={image.thumbnailSrc ?? image.src} alt="" width={96} height={64} unoptimized={image.src.endsWith(".svg") || image.src.startsWith("/api/legacy-catalog-image/") || image.src.startsWith("/api/public-catalog-media/")} /></button>)}
  </div>;
}

export function VisualMedia({ images, locale, className = "", priority = false, watermark = "auto", sizes = "(max-width: 767px) 100vw, 33vw" }: {
  images: Visual[];
  locale: Locale;
  className?: string;
  priority?: boolean;
  watermark?: PublicWatermarkMode;
  sizes?: string;
}) {
  const orderedImages = useMemo(() => orderPublicVisuals(images), [images]);
  const [index, setIndex] = useState(0);
  const [opened, setOpened] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [naturalSize, setNaturalSize] = useState<{ src: string; ratio: number } | null>(null);
  const zoomRef = useRef(1);
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const pendingAnchor = useRef<ReturnType<typeof galleryZoomAnchor> | null>(null);
  const zoomed = zoom > 1;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const inlineThumbs = useRef<HTMLDivElement>(null);
  const dialogThumbs = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const labels = getDictionary(locale).labels;
  const selected = index % Math.max(orderedImages.length, 1);
  const current = orderedImages[selected];
  const watermarkEnabled = shouldUsePublicWatermark(current, watermark);
  const variant = normalizePublicVisualVariant(current) ?? "default";
  const ratio = naturalSize && naturalSize.src === current?.src ? naturalSize.ratio : (current?.width && current?.height ? current.width / current.height : 1.6);
  const zoomOutLabel = { bg: "Намали изображението", en: "Zoom out", el: "Σμίκρυνση εικόνας", sr: "Umanji sliku" }[locale];

  const resetZoom = useCallback(() => {
    pendingAnchor.current = null;
    zoomRef.current = 1;
    setZoom(1);
    if (stageRef.current) { stageRef.current.scrollLeft = 0; stageRef.current.scrollTop = 0; }
  }, []);

  const changeZoom = useCallback((requested: number, x?: number, y?: number) => {
    const stage = stageRef.current, frame = frameRef.current;
    if (!stage || !frame) return;
    const next = clampGalleryZoom(requested);
    if (next === zoomRef.current) return;
    const rect = stage.getBoundingClientRect();
    pendingAnchor.current = galleryZoomAnchor(frame.getBoundingClientRect(), x ?? rect.left + stage.clientWidth / 2, y ?? rect.top + stage.clientHeight / 2);
    zoomRef.current = next;
    setZoom(next);
  }, []);

  // Native non-passive listener: wheel over the photograph zooms, not the page.
  // Leave Ctrl/Meta+wheel available to the browser's own accessibility zoom.
  useEffect(() => {
    const stage = stageRef.current;
    if (!opened || !stage) return;
    function onWheel(event: WheelEvent) {
      if (event.ctrlKey || event.metaKey || event.deltaY === 0 || !event.cancelable) return;
      event.preventDefault();
      changeZoom(wheelGalleryZoom(zoomRef.current, event.deltaY, event.deltaMode), event.clientX, event.clientY);
    }
    stage.addEventListener("wheel", onWheel, { passive: false });
    return () => stage.removeEventListener("wheel", onWheel);
  }, [opened, changeZoom]);

  useLayoutEffect(() => {
    const stage = stageRef.current, frame = frameRef.current, anchor = pendingAnchor.current;
    pendingAnchor.current = null;
    if (!stage || !frame || !anchor) return;
    const offset = galleryZoomOffset(frame.getBoundingClientRect(), anchor);
    stage.scrollLeft += offset.x;
    stage.scrollTop += offset.y;
  }, [zoom]);

  useEffect(() => {
    const node = dialog.current;
    if (!opened || !node) return;
    if (!node.open) node.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = old;
      if (node.open) node.close();
    };
  }, [opened]);

  // Scroll only the thumbnail rail, never the surrounding page.
  useEffect(() => {
    const rail = opened ? dialogThumbs.current : inlineThumbs.current;
    const active = rail?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!rail || !active) return;
    const viewport = rail.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    const delta = galleryThumbnailScrollDelta(viewport.left + rail.clientLeft, rail.clientWidth, item.left, item.right);
    if (delta !== 0) rail.scrollLeft += delta;
  }, [selected, opened, orderedImages.length]);

  function close() {
    if (dialog.current?.open) dialog.current.close();
    setOpened(false);
    resetZoom();
    trigger.current?.focus();
  }

  function choose(i: number) {
    setIndex(i);
    resetZoom();
  }

  function move(step: number) {
    if (orderedImages.length > 1) {
      setIndex((value) => nextGalleryIndex(value, step, orderedImages.length));
      resetZoom();
    }
  }

  if (!current) return <BrandPlaceholder className={className} />;


  const failed = failedSrc === current.src;

  return <div className={`visual-media ${className}`} data-public-visual-variant={variant} data-public-watermark={watermarkEnabled ? "on" : "off"}>
    <div className={`visual-inline-stage${orderedImages.length > 1 ? " visual-inline-stage--multiple" : ""}`} onKeyDown={(event) => {
      if (orderedImages.length <= 1 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    {failed ? <BrandPlaceholder className="visual-inline-fallback" /> : <button ref={trigger} className="visual-trigger" type="button" aria-label={`${labels.zoomImage}: ${current.alt}`} onClick={() => setOpened(true)}>
      <Image src={current.src} alt={current.alt} fill sizes={sizes} priority={priority} unoptimized={current.src.endsWith(".svg") || current.src.startsWith("/api/legacy-catalog-image/") || current.src.startsWith("/api/public-catalog-media/")} className="visual-photo" onError={() => { setFailedSrc(current.src); setOpened(false); resetZoom(); }} />
      {watermarkEnabled && <Watermark />}
      {current.demo && <span className="demo-badge visual-demo">{representative[locale]}</span>}
      {orderedImages.length > 1 && <span className="gallery-count" aria-live="polite" aria-atomic="true">{selected + 1} / {orderedImages.length}</span>}
      <span className="zoom-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5" /></svg></span>
    </button>}
    {orderedImages.length > 1 && <>
      {failed && <span className="gallery-count" aria-live="polite" aria-atomic="true">{selected + 1} / {orderedImages.length}</span>}
      <button className="gallery-inline-arrow gallery-inline-arrow--previous" type="button" aria-label={labels.previousImage} title={labels.previousImage} onClick={() => move(-1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg></button>
      <button className="gallery-inline-arrow gallery-inline-arrow--next" type="button" aria-label={labels.nextImage} title={labels.nextImage} onClick={() => move(1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>
    </>}
    </div>
    {!opened && <GalleryThumbnails ref={inlineThumbs} images={orderedImages} selected={selected} label={labels.galleryImages} onChoose={choose} />}
    <dialog ref={dialog} className="image-dialog" aria-label={current.alt} onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }} onKeyDown={(event) => { if (orderedImages.length > 1 && event.key === "ArrowLeft") { event.preventDefault(); move(-1); } if (orderedImages.length > 1 && event.key === "ArrowRight") { event.preventDefault(); move(1); } }}>
      {opened && <div className="image-dialog__content">
        <div className="gallery-toolbar"><span aria-live="polite">{selected + 1} / {orderedImages.length}</span><div className="gallery-controls"><button type="button" aria-label={zoomOutLabel} title={zoomOutLabel} disabled={!zoomed} onClick={() => changeZoom(zoomRef.current / 1.25)}>−</button><button type="button" className="gallery-zoom-reset" aria-label={labels.resetZoom} title={labels.resetZoom} onClick={resetZoom}>{Math.round(zoom * 100)}%</button><button type="button" aria-label={labels.zoomDetails} title={labels.zoomDetails} disabled={zoom >= MAX_GALLERY_ZOOM} onClick={() => changeZoom(zoomRef.current * 1.25)}>+</button><button type="button" className="dialog-close" aria-label={labels.close} onClick={close}>×</button></div></div>
        <div ref={stageRef} className={`gallery-stage${zoomed ? " is-zoomed" : ""}`} onTouchStart={(event) => { const point = event.touches[0]; touch.current = { x: point.clientX, y: point.clientY }; }} onTouchCancel={() => { touch.current = null; }} onTouchEnd={(event) => { const start = touch.current, point = event.changedTouches[0]; touch.current = null; if (!zoomed && start && point && Math.abs(point.clientX - start.x) > 55 && Math.abs(point.clientX - start.x) > Math.abs(point.clientY - start.y) * 1.5) move(point.clientX < start.x ? 1 : -1); }}>
          <div ref={frameRef} className="gallery-image-frame" key={current.src} style={{ width: `min(${zoom * 100}cqw, calc(var(--gallery-fit-height) * ${zoom * ratio}))` }}><Image src={current.src} alt={current.alt} width={current.width ?? 1600} height={current.height ?? 1000} unoptimized className="gallery-full-photo" onLoad={(event) => { const image = event.currentTarget; if (image.naturalWidth > 0 && image.naturalHeight > 0) setNaturalSize({ src: current.src, ratio: image.naturalWidth / image.naturalHeight }); }} />{watermarkEnabled && <Watermark />}</div>
        </div>
        <div className="image-dialog__caption"><span>{current.alt}{current.demo ? ` · ${representative[locale]}` : ""}</span>{orderedImages.length > 1 && <div className="gallery-controls"><button type="button" onClick={() => move(-1)} aria-label={labels.previousImage}>←</button><button type="button" onClick={() => move(1)} aria-label={labels.nextImage}>→</button></div>}</div><GalleryThumbnails ref={dialogThumbs} images={orderedImages} selected={selected} label={labels.galleryImages} onChoose={choose} inDialog />
      </div>}
    </dialog>
  </div>;
}
