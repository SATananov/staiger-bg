"use client";

import Image from "next/image";
import type {HeroDocument} from "@/lib/site-content/hero-content";
import styles from "./industrial-home.module.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { INITIAL_HERO_SECTION, HERO_SECTIONS, HERO_INTERVAL_MS, wrapHeroIndex, heroCanAdvance } from "@/services/legacy-catalog/hero-model";

const initialSlide = HERO_SECTIONS.indexOf(INITIAL_HERO_SECTION);

const labels={
  bg:{section:"Разгледайте секцията"},
  en:{section:"Explore this section"},
  el:{section:"Δείτε την ενότητα"},
  sr:{section:"Pogledajte sekciju"}
} as const;
export function HeroSlider({locale,content=null,version=0}:{locale:Locale;content?:HeroDocument|null;version?:number}) {
  const t=getDictionary(locale),c=t.hero,l=labels[locale];
  const [active,setActive]=useState(initialSlide),[paused,setPaused]=useState(false),[hovered,setHovered]=useState(false),[focused,setFocused]=useState(false);
  useEffect(()=>{
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer=window.setInterval(()=>{
      if(heroCanAdvance({paused,hovered,focused,reducedMotion:preference.matches,hidden:document.hidden,dialogOpen:!!document.querySelector("dialog[open]")}))setActive(i=>wrapHeroIndex(i+1));
    },HERO_INTERVAL_MS);
    return()=>window.clearInterval(timer);
  },[active,paused,hovered,focused]);
  const key=HERO_SECTIONS[active];
  const copy=content?.slides[key]?.text[locale];
  const imageKey=content?.slides[key]?.imageKey;
  const select=(index:number)=>setActive(wrapHeroIndex(index));
  const secondary=key==="rentals"?"/sales":key==="sales"?"/rentals":key==="service"?"/service/mobile":"/contacts";
  return <section className={`hero-slider hero-slider--panoramic ${styles.hero}`} aria-label={c.slides} data-slide={key} data-motion={paused||hovered||focused?"paused":"playing"} onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocused(false);}}>
    <div className="hero-stage hero-stage--panoramic"><div className="container hero-stage__inner">
      <div className="hero-copy" key={`copy-${active}`}><p className="hero-kicker"><span/>{copy?.kicker??t.nav[key]}</p><h1>{copy?.title??(key==="sales"?t.brand.slogan:c.titles[active])}</h1><p>{copy?.description??c.descriptions[active]}</p><div className="hero__actions"><Link className="button button--primary" href={hrefFor(locale,`/${key}`)}>{key==="rentals"&&(!copy?.primary||copy.primary===c.calls[active])?t.actions.rentals:copy?.primary??c.calls[active]} <span aria-hidden="true">→</span></Link><Link className="button button--secondary" href={hrefFor(locale,secondary)}>{key==="rentals"&&(!copy?.secondary||copy.secondary===t.actions.sales)?t.labels.salesTitle:copy?.secondary??(key==="rentals"?t.labels.salesTitle:key==="sales"?t.actions.rentals:key==="service"?c.mobileService:t.actions.contact)} <span aria-hidden="true">↗</span></Link></div></div>
      <figure className="hero-panorama" key={`media-${active}`}>
        <Link className="hero-panorama__link" href={hrefFor(locale,`/${key}`)} aria-label={`${l.section}: ${t.nav[key]}`}>
          {imageKey?<Image src={`/api/site-hero-image?slide=${key}&v=${version}`} alt={copy?.title??c.titles[active]} fill sizes="(max-width: 700px) 100vw, 1122px" unoptimized loading="eager" fetchPriority={active===initialSlide?"high":"auto"} className="hero-panorama__photo"/>:<picture>
            <source type="image/webp" srcSet={`/images/demo/slides/${key}-480.webp 480w, /images/demo/slides/${key}-800.webp 800w, /images/demo/slides/${key}.webp 1122w`} sizes="(max-width: 700px) 100vw, 1122px"/>
            <Image src={`/images/demo/slides/${key}.webp`} alt={c.titles[active]} fill sizes="(max-width: 700px) 100vw, 1122px" unoptimized loading={active===initialSlide?"eager":"lazy"} fetchPriority={active===initialSlide?"high":"auto"} className="hero-panorama__photo"/>
          </picture>}
        </Link>
      </figure>
    </div></div>
    <div className="slider-rail slider-rail--compact">
      <div className="container slider-rail__inner slider-rail__inner--compact">
        <div className="hero-pagination" role="group" aria-label={c.slides}>
          {HERO_SECTIONS.map((section,i)=><button type="button" className={`hero-pagination__dot${i===active?" is-selected":""}`} aria-label={`${String(i+1).padStart(2,"0")} / ${HERO_SECTIONS.length} — ${t.nav[section]}`} aria-pressed={i===active} key={section} onClick={()=>select(i)}><span aria-hidden="true"/>{t.nav[section]}</button>)}
        </div>
        <div className="slider-controls slider-controls--compact">
          <button type="button" aria-label={c.previous} onClick={()=>select(active-1)}><span aria-hidden="true">←</span></button>
          <button type="button" aria-label={paused?c.play:c.pause} aria-pressed={paused} onClick={()=>setPaused(v=>!v)}><span aria-hidden="true">{paused?"▶":"Ⅱ"}</span></button>
          <button type="button" aria-label={c.next} onClick={()=>select(active+1)}><span aria-hidden="true">→</span></button>
        </div>
      </div>
    </div>
  </section>;
}
