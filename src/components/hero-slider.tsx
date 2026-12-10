"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { VisualMedia } from "@/components/visuals";

const sections = ["rentals", "sales", "service", "transport", "projects"] as const;
export function HeroSlider({locale}:{locale:Locale}) {
  const t=getDictionary(locale), c=t.hero;
  const [active,setActive]=useState(0),[paused,setPaused]=useState(false),[hovered,setHovered]=useState(false),[focused,setFocused]=useState(false);
  useEffect(()=>{
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    if(paused||hovered||focused||preference.matches)return;
    const timer=window.setInterval(()=>{if(!document.hidden&&!document.querySelector("dialog[open]"))setActive(i=>(i+1)%sections.length);},7000);
    return()=>window.clearInterval(timer);
  },[paused,hovered,focused]);
  const key=sections[active];
  const select=(index:number)=>{setActive((index+sections.length)%sections.length);setPaused(true);};
  return <section className="hero-slider" aria-label={c.slides} onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} onFocusCapture={()=>setFocused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocused(false);}}>
    <div className="hero-stage"><div className="container hero-stage__inner"><div className="hero-copy" key={`copy-${active}`}><p className="hero-kicker"><span/>{t.nav[key]} <span className="hero-number">0{active+1} / 05</span></p><h1>{c.titles[active]}</h1><p>{c.descriptions[active]}</p><div className="hero__actions"><Link className="button button--primary" href={hrefFor(locale,`/${key}`)}>{c.calls[active]} <span aria-hidden="true">→</span></Link><Link className="button button--secondary" href={hrefFor(locale,active===0?"/sales":active===1?"/rentals":active===2?"/service/mobile":"/contacts")}>{active===0?t.actions.sales:active===1?t.actions.rentals:active===2?c.mobileService:t.actions.contact} <span aria-hidden="true">↗</span></Link></div></div><VisualMedia key={`media-${active}`} images={[{src:`/images/demo/slides/${key}.webp`,alt:c.titles[active],demo:true}]} locale={locale} className="hero-media" priority={active===0} sizes="(max-width: 767px) 100vw, 65vw" /></div></div>
    <div className="slider-rail"><div className="container slider-rail__inner"><div className="slider-tabs" aria-label={c.slides}>{sections.map((section,i)=><button type="button" className={i===active?"is-selected":""} aria-pressed={i===active} key={section} onClick={()=>select(i)}><span>0{i+1}</span>{t.nav[section]}</button>)}</div><div className="slider-controls"><button type="button" aria-label={c.previous} onClick={()=>select(active-1)}>←</button><button type="button" aria-label={paused?c.play:c.pause} onClick={()=>setPaused(v=>!v)}>{paused?"▶":"Ⅱ"}</button><button type="button" aria-label={c.next} onClick={()=>select(active+1)}>→</button></div></div></div>
  </section>;
}
