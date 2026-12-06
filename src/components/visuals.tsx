"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/config/locales";

const wording = {
  bg: { demo: "Демо изображение", zoom: "Увеличи изображението", close: "Затвори", prev: "Предишно изображение", next: "Следващо изображение", detail: "Увеличи детайлите", reset: "Нормален размер" },
  en: { demo: "Illustrative image", zoom: "Enlarge image", close: "Close", prev: "Previous image", next: "Next image", detail: "Zoom in", reset: "Normal size" },
  el: { demo: "Ενδεικτική εικόνα", zoom: "Μεγέθυνση εικόνας", close: "Κλείσιμο", prev: "Προηγούμενη εικόνα", next: "Επόμενη εικόνα", detail: "Μεγέθυνση", reset: "Κανονικό μέγεθος" },
  sr: { demo: "Ilustrativna slika", zoom: "Uvećaj sliku", close: "Zatvori", prev: "Prethodna slika", next: "Sledeća slika", detail: "Uvećaj detalje", reset: "Normalna veličina" },
};
export type Visual = { src: string; alt: string; demo?: boolean; width?: number; height?: number };

export function Watermark() {
  return <span className="image-watermark" aria-hidden="true"><Image src="/images/brand/watermark.svg" alt="" width={640} height={150} unoptimized /></span>;
}

export function VisualMedia({ images, locale, className = "", priority = false, sizes = "(max-width: 767px) 100vw, 33vw" }: { images: Visual[]; locale: Locale; className?: string; priority?: boolean; sizes?: string }) {
  const [index, setIndex] = useState(0);
  const [opened, setOpened] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const touch = useRef<{x:number;y:number}|null>(null);
  const t = wording[locale];
  const selected = index % Math.max(images.length, 1);
  const current = images[selected];
  useEffect(() => {
    const node = dialog.current;
    if (!opened || !node) return;
    if (!node.open) node.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = old; if (node.open) node.close(); };
  }, [opened]);
  function close() { if (dialog.current?.open) dialog.current.close(); setOpened(false); setZoomed(false); trigger.current?.focus(); }
  function choose(i:number) {setIndex(i);setZoomed(false);}
  function move(step: number) { if(images.length>1){setIndex(value => (value + step + images.length) % images.length);setZoomed(false);} }
  if (!current) return null;
  const thumbs = (inDialog:boolean) => images.length>1 && <div className={`gallery-thumbs${inDialog?" gallery-thumbs--dialog":""}`} aria-label={`${selected+1} / ${images.length}`}>{images.map((image,i) => <button key={`${image.src}-${i}`} type="button" aria-label={`${i+1}: ${image.alt}`} aria-pressed={i===selected} onClick={() => choose(i)}><Image src={image.src} alt="" width={96} height={64} unoptimized={image.src.endsWith(".svg")}/></button>)}</div>;
  return <div className={`visual-media ${className}`}>
    <button ref={trigger} className="visual-trigger" type="button" aria-label={`${t.zoom}: ${current.alt}`} onClick={() => setOpened(true)}>
      <Image src={current.src} alt={current.alt} fill sizes={sizes} priority={priority} unoptimized={current.src.endsWith(".svg")} className="visual-photo" />
      <Watermark />
      {current.demo && <span className="demo-badge visual-demo">{t.demo}</span>}
      {images.length>1&&<span className="gallery-count">{selected+1} / {images.length}</span>}
      <span className="zoom-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/></svg></span>
    </button>
    {!opened && thumbs(false)}
    <dialog ref={dialog} className="image-dialog" aria-label={current.alt} onCancel={event => {event.preventDefault();close();}} onClick={event => {if(event.target===event.currentTarget) close();}} onKeyDown={event => {if(images.length>1&&event.key==="ArrowLeft"){event.preventDefault();move(-1);}if(images.length>1&&event.key==="ArrowRight"){event.preventDefault();move(1);}}}>
      {opened && <div className="image-dialog__content">
        <div className="gallery-toolbar"><span aria-live="polite">{selected+1} / {images.length}</span><div className="gallery-controls"><button type="button" aria-label={zoomed?t.reset:t.detail} aria-pressed={zoomed} onClick={()=>setZoomed(v=>!v)}>{zoomed?"−":"+"}</button><button type="button" className="dialog-close" aria-label={t.close} onClick={close}>×</button></div></div>
        <div className={`gallery-stage${zoomed?" is-zoomed":""}`} onTouchStart={e=>{const p=e.touches[0];touch.current={x:p.clientX,y:p.clientY};}} onTouchCancel={()=>{touch.current=null;}} onTouchEnd={e=>{const start=touch.current,p=e.changedTouches[0];touch.current=null;if(!zoomed&&start&&p&&Math.abs(p.clientX-start.x)>55&&Math.abs(p.clientX-start.x)>Math.abs(p.clientY-start.y)*1.5)move(p.clientX<start.x?1:-1);}}>
          <div className="gallery-image-frame" key={current.src}><Image src={current.src} alt={current.alt} width={current.width??1600} height={current.height??1000} unoptimized className="gallery-full-photo"/><Watermark/></div>
        </div>
        <div className="image-dialog__caption"><span>{current.alt}{current.demo?` · ${t.demo}`:""}</span>{images.length>1&&<div className="gallery-controls"><button type="button" onClick={()=>move(-1)} aria-label={t.prev}>←</button><button type="button" onClick={()=>move(1)} aria-label={t.next}>→</button></div>}</div>{thumbs(true)}
      </div>}
    </dialog>
  </div>;
}
