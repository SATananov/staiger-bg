"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Locale } from "@/config/locales";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { VisualMedia } from "@/components/visuals";

const calls = {bg:["Вижте техниката за продажба","Вижте техниката под наем","Сервизни услуги","Транспортни услуги","Вижте проектите"],en:["View equipment for sale","View rental equipment","Service options","Transport services","View projects"],el:["Δείτε εξοπλισμό προς πώληση","Δείτε εξοπλισμό προς ενοικίαση","Υπηρεσίες σέρβις","Υπηρεσίες μεταφοράς","Δείτε τα έργα"],sr:["Pogledajte opremu za prodaju","Pogledajte opremu za najam","Servisne usluge","Transportne usluge","Pogledajte projekte"]} as const;
const sections = ["sales", "rentals", "service", "transport", "projects"] as const;
const content = {
  bg: {titles:["Продажба на специализирана техника", "Техника под наем", "Професионален сервиз", "Специализиран транспорт", "Решения за вашия проект"], descriptions:["Открийте подемна и строителна техника за вашия бизнес.", "Изберете подходящата машина за работа на височина и на терен.", "Ремонт, диагностика и поддръжка на повдигателни съоръжения.", "Транспортни решения за машини и тежки товари.", "Техника и услуги за строителни и индустриални дейности."], view:"Разгледайте", pause:"Пауза", play:"Пусни", previous:"Предишен слайд", next:"Следващ слайд", slides:"Секции"},
  en: {titles:["Specialized equipment for sale", "Rental equipment", "Professional servicing", "Specialized transport", "Solutions for your project"], descriptions:["Explore lifting and construction equipment for your business.", "Choose suitable equipment for work at height and on site.", "Repair, diagnostics and maintenance of lifting equipment.", "Transport solutions for machinery and heavy loads.", "Equipment and services for construction and industrial work."],view:"Explore",pause:"Pause",play:"Play",previous:"Previous slide",next:"Next slide",slides:"Sections"},
  el: {titles:["Ειδικός εξοπλισμός προς πώληση", "Εξοπλισμός προς ενοικίαση", "Επαγγελματικό σέρβις", "Ειδικές μεταφορές", "Λύσεις για το έργο σας"], descriptions:["Ανακαλύψτε ανυψωτικά και κατασκευαστικά μηχανήματα.", "Επιλέξτε κατάλληλο εξοπλισμό για εργασία σε ύψος.", "Επισκευή και συντήρηση ανυψωτικών μηχανημάτων.", "Μεταφορές μηχανημάτων και βαρέων φορτίων.", "Εξοπλισμός και υπηρεσίες για κατασκευαστικά έργα."],view:"Δείτε",pause:"Παύση",play:"Έναρξη",previous:"Προηγούμενη διαφάνεια",next:"Επόμενη διαφάνεια",slides:"Ενότητες"},
  sr: {titles:["Prodaja specijalizovane opreme", "Oprema za iznajmljivanje", "Profesionalni servis", "Specijalizovani transport", "Rešenja za vaš projekat"], descriptions:["Pronađite opremu za dizanje i građevinske mašine.", "Izaberite opremu za rad na visini i na terenu.", "Popravka, dijagnostika i održavanje opreme.", "Transport mašina i teških tereta.", "Oprema i usluge za građevinske i industrijske radove."],view:"Pogledajte",pause:"Pauza",play:"Pokreni",previous:"Prethodni slajd",next:"Sledeći slajd",slides:"Sekcije"},
};
export function HeroSlider({locale}:{locale:Locale}) {
  const t=getDictionary(locale), c=content[locale];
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
    <div className="hero-stage"><div className="container hero-stage__inner"><div className="hero-copy" key={`copy-${active}`}><p className="hero-kicker"><span/>{t.nav[key]} <span className="hero-number">0{active+1} / 05</span></p><h1>{c.titles[active]}</h1><p>{c.descriptions[active]}</p><div className="hero__actions"><Link className="button button--primary" href={hrefFor(locale,`/${key}`)}>{calls[locale][active]} <span aria-hidden="true">→</span></Link><Link className="button button--secondary" href={hrefFor(locale,active===0?"/rentals":active===2?"/service/mobile":"/contacts")}>{active===0?t.nav.rentals:active===2?({bg:"Мобилен сервиз",en:"Mobile service",el:"Κινητό σέρβις",sr:"Mobilni servis"})[locale]:t.actions.contact} <span aria-hidden="true">↗</span></Link></div></div><VisualMedia key={`media-${active}`} images={[{src:`/images/demo/slides/${key}.webp`,alt:c.titles[active],demo:true}]} locale={locale} className="hero-media" priority={active===0} sizes="(max-width: 767px) 100vw, 65vw" /></div></div>
    <div className="slider-rail"><div className="container slider-rail__inner"><div className="slider-tabs" aria-label={c.slides}>{sections.map((section,i)=><button type="button" className={i===active?"is-selected":""} aria-pressed={i===active} key={section} onClick={()=>select(i)}><span>0{i+1}</span>{t.nav[section]}</button>)}</div><div className="slider-controls"><button type="button" aria-label={c.previous} onClick={()=>select(active-1)}>←</button><button type="button" aria-label={paused?c.play:c.pause} onClick={()=>setPaused(v=>!v)}>{paused?"▶":"Ⅱ"}</button><button type="button" aria-label={c.next} onClick={()=>select(active+1)}>→</button></div></div></div>
  </section>;
}
