"use client";

/* eslint @next/next/no-img-element: off -- The same-origin endpoint authorizes access and redirects to a short-lived private thumbnail. */

import { useEffect, useRef, useState } from "react";

export function PrivateGalleryPreview({ src, alt }: { src: string; alt: string }) {
  const [unavailable, setUnavailable] = useState(false);
  const [opened, setOpened] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    if (opened && node && !node.open) node.showModal();
    else if (!opened && node?.open) node.close();
  }, [opened]);
  if (unavailable) return <div className="machine-gallery-preview-unavailable" role="status">Визуализацията временно не е достъпна. Оригиналът не е променен.</div>;
  const enlargedSrc = src.replace("variant=thumbnail", "variant=main");
  return <>
    <div className="machine-gallery-card__preview-box" style={{ position: "relative", width: "100%", height: "min(220px, 55vw)", minHeight: 150, maxHeight: 220, overflow: "hidden" }}><button type="button" className="machine-gallery-card__zoom" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} onClick={() => setOpened(true)} aria-label={"Увеличи прегледа: " + alt}>
      <img src={src} alt={alt} loading="lazy" decoding="async" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }} onError={() => setUnavailable(true)} />
      <span aria-hidden="true">Увеличи</span>
    </button></div>
    <dialog ref={dialog} className="machine-gallery-lightbox" aria-label={alt} style={{ position: "fixed", inset: 0, width: "min(94vw, 1100px)", maxWidth: "94vw", maxHeight: "90dvh", margin: "auto", padding: 0, border: "1px solid rgba(255,255,255,.2)", borderRadius: 12, background: "#041d39", color: "#fff", overflow: "auto", boxShadow: "0 20px 70px rgba(0,0,0,.45)" }} onCancel={(event) => { event.preventDefault(); setOpened(false); }} onClick={(event) => { if (event.target === event.currentTarget) setOpened(false); }}>
      <div className="machine-gallery-lightbox__content" style={{ position: "relative", padding: 16 }}>
        <button type="button" className="machine-gallery-lightbox__close" style={{ position: "absolute", zIndex: 2, top: 20, right: 20, width: 44, height: 44, border: "1px solid rgba(255,255,255,.5)", borderRadius: 8, background: "#041d39", color: "#fff", fontSize: 28, lineHeight: 1 }} onClick={() => setOpened(false)} aria-label="Затвори">×</button>
        <div className="machine-gallery-lightbox__image" style={{ position: "relative", width: "100%", height: "min(72dvh, 760px)", minHeight: 220, background: "#02152b", borderRadius: 8, overflow: "hidden" }}><img src={enlargedSrc} alt={alt} loading="lazy" decoding="async" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }} onError={() => setUnavailable(true)} /></div>
        <p style={{ margin: "10px 52px 0 0", color: "#e5eef7", overflowWrap: "anywhere" }}>{alt}</p>
      </div>
    </dialog>
  </>;
}
