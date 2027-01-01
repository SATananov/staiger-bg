"use client";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {moveGalleryIndex,type GalleryLightboxItem} from "./gallery-preview-items";

/* eslint @next/next/no-img-element: off -- same-origin authorized endpoints serve private image derivatives. */

import { useEffect, useRef, useState } from "react";

export type {GalleryLightboxItem} from "./gallery-preview-items";

export function PrivateGalleryPreview({ src, alt, items, itemIndex }: {
  src: string;
  alt: string;
  items?: GalleryLightboxItem[];
  itemIndex?: number;
}) {
  const galleryItems = items?.length ? items : [{ src, alt, caption: alt, filename: "Изображение от досието", id: "current" }];
  const initialIndex = Math.min(itemIndex ?? 0, galleryItems.length - 1);
  const [unavailable, setUnavailable] = useState(false);
  const [unavailableItems, setUnavailableItems] = useState<Set<number>>(() => new Set());
  const [opened, setOpened] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const dialog = useRef<HTMLDialogElement>(null);
  const selected = galleryItems[selectedIndex] ?? galleryItems[initialIndex];

  useEffect(() => {
    const node = dialog.current;
    if (opened && node && !node.open) openFloatingDialog(node);
    else if (!opened && node?.open) node.close();
  }, [opened]);

  useEffect(() => {
    if (!opened) return;
    const move = (event: KeyboardEvent) => {
      if(!dialog.current?.contains(document.activeElement))return;
      if (event.key === "ArrowRight" && selectedIndex < galleryItems.length - 1) {
        event.preventDefault();
        setSelectedIndex((index) => moveGalleryIndex(index,1,galleryItems.length));
      } else if (event.key === "ArrowLeft" && selectedIndex > 0) {
        event.preventDefault();
        setSelectedIndex((index) => moveGalleryIndex(index,-1,galleryItems.length));
      }
    };
    window.addEventListener("keydown", move);
    return () => window.removeEventListener("keydown", move);
  }, [opened, selectedIndex, galleryItems.length]);

  if (unavailable) return <div className="machine-gallery-preview-unavailable" role="status">Визуализацията временно не е достъпна. Оригиналът не е променен.</div>;
  return <>
    <div className="machine-gallery-card__preview-box" style={{ position: "relative", width: "100%", height: "min(220px, 55vw)", minHeight: 150, maxHeight: 220, overflow: "hidden" }}>
      <button data-admin-window-trigger={`gallery:${galleryItems[initialIndex]?.id??"current"}`} type="button" className="machine-gallery-card__zoom" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} onClick={() => { setSelectedIndex(initialIndex); setOpened(true); }} aria-label={`Увеличи прегледа: ${alt}`}>
        <img src={src} alt={alt} loading="lazy" decoding="async" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }} onError={() => setUnavailable(true)} />
        <span aria-hidden="true">Увеличи</span>
      </button>
    </div>
    <dialog data-admin-window-id={`gallery:${galleryItems[initialIndex]?.id??"current"}`} data-admin-window-scroll="true" ref={dialog} className="machine-gallery-lightbox" aria-label="Галерия на машината" style={{ border: "1px solid rgba(255,255,255,.2)", background: "#041d39", color: "#fff", boxShadow: "0 20px 70px rgba(0,0,0,.45)" }} onCancel={(event) => { event.preventDefault(); setOpened(false); }}>
      <div className="admin-window-content machine-gallery-lightbox__content" style={{ display: "flex", flexDirection: "column", flex: "1 1 0", minHeight: 0, minWidth: 0, overflow: "hidden", gap: 8, padding: 12, boxSizing: "border-box" }}>
        {selected && <>
          <div className="machine-gallery-lightbox__image" style={{ position: "relative", flex: "1 1 0", minHeight: 0, minWidth: 0, overflow: "hidden", background: "#02152b", borderRadius: 8 }}>
            {unavailableItems.has(selectedIndex) ? <p role="status" style={{ padding: 24 }}>Тази снимка временно не е достъпна.</p> : <img src={selected.src.replace("variant=thumbnail", "variant=main")} alt={selected.alt} loading="eager" decoding="async" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }} onError={() => setUnavailableItems((current) => new Set(current).add(selectedIndex))} />}
          </div>
          <p aria-live="polite" style={{ margin: 0, flex: "0 0 auto", maxHeight: "3em", overflow: "auto", color: "#e5eef7", overflowWrap: "anywhere", fontWeight: 700 }}>{selected.caption}</p>
          <nav aria-label="Навигация в галерията" className="machine-gallery-lightbox__navigation" style={{ display: "flex", flex: "0 0 auto", alignItems: "center", justifyContent: "space-between", gap: 8, margin: 0 }}>
            <button type="button" className="machine-gallery-lightbox__step" disabled={selectedIndex === 0} onClick={() => setSelectedIndex((index) => Math.max(0, index - 1))} aria-label="Предишна снимка" style={{ position: "static", flex: "0 0 auto", minHeight: 44, padding: "8px 14px", border: "1px solid #ffffff70", borderRadius: 7, background: "#082d58", color: "#fff" }}>← Предишна</button>
            <span aria-label={`Снимка ${selectedIndex + 1} от ${galleryItems.length}`} style={{ alignSelf: "center", color: "#d4dfeb", fontSize: 13 }}>{selectedIndex + 1} / {galleryItems.length}</span>
            <button type="button" className="machine-gallery-lightbox__step" disabled={selectedIndex >= galleryItems.length - 1} onClick={() => setSelectedIndex((index) => Math.min(galleryItems.length - 1, index + 1))} aria-label="Следваща снимка" style={{ position: "static", flex: "0 0 auto", minHeight: 44, padding: "8px 14px", border: "1px solid #ffffff70", borderRadius: 7, background: "#082d58", color: "#fff" }}>Следваща →</button>
          </nav>
          <details style={{ flex: "0 1 auto", minHeight: 0, maxHeight: "40%", overflow: "auto", color: "#d4dfeb", fontSize: 13 }}><summary style={{ cursor: "pointer" }}>Информация за снимката</summary><p style={{ overflowWrap: "anywhere" }}>{selected.filename}</p><details><summary style={{ cursor: "pointer" }}>Служебни данни</summary><code style={{ overflowWrap: "anywhere" }}>{selected.id}</code></details></details>
        </>}
      </div>
    </dialog>
  </>;
}
