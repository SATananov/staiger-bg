"use client";
import Image from "next/image";
import Link from "next/link";
import {useEffect,useRef,useState,type KeyboardEvent} from "react";
import type {Locale} from "@/config/locales";
import type {PageText} from "@/lib/site-content/model";
import {getDictionary} from "@/lib/i18n";
import {hrefFor} from "@/lib/routes";
import {contacts} from "@/services/company";
import styles from "./projects-experience.module.css";
import {ProjectTruckImage} from "./project-truck-image";

const copy={
 bg:{gallery:"Галерия",open:"Увеличи изображението",close:"Затвори",prev:"Предишно",next:"Следващо",illustration:"Илюстративно изображение",contact:"Запитване за проект",email:"Изпрати запитване"},
 en:{gallery:"Gallery",open:"Enlarge image",close:"Close",prev:"Previous",next:"Next",illustration:"Illustrative image",contact:"Project enquiry",email:"Send an enquiry"},
 el:{gallery:"Συλλογή",open:"Μεγέθυνση εικόνας",close:"Κλείσιμο",prev:"Προηγούμενο",next:"Επόμενο",illustration:"Ενδεικτική εικόνα",contact:"Αίτημα έργου",email:"Στείλτε αίτημα"},
 sr:{gallery:"Galerija",open:"Uvećaj sliku",close:"Zatvori",prev:"Prethodno",next:"Sledeće",illustration:"Ilustrativna slika",contact:"Upit za projekat",email:"Pošaljite upit"}
} satisfies Record<Locale,Record<string,string>>;
const localImages=["facade","warehouse","delivery-livery-v3"] as const;
type ProjectImage={src:string;illustrative:boolean};

export function ProjectsExperience({locale,content}:{locale:Locale;content:PageText}){
 const c=copy[locale],t=getDictionary(locale);
 const [photos,setPhotos]=useState<Record<string,boolean>>({});
 const [failed,setFailed]=useState<Record<string,boolean>>({});
 const [selected,setSelected]=useState(0);
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const controller=new AbortController();
  fetch("/api/public-showcase-photos?page=projects",{signal:controller.signal,cache:"no-store"})
   .then(r=>r.ok?r.json():{}).then(setPhotos).catch(()=>{});
  return ()=>controller.abort();
 },[]);
 function photo(slot:string,fallback:string):ProjectImage{
  return photos[slot]&&!failed[slot]
   ?{src:"/api/public-showcase-photos?page=projects&slot="+slot,illustrative:false}
   :{src:"/images/projects-editorial/project-"+fallback+".webp",illustrative:true};
 }
 const hero=photo("projects-hero","hero");
 const images=localImages.map((name,i)=>photo("projects-"+i,name));
 const count=images.length;
 function step(delta:number){setSelected(i=>(i+delta+count)%count);}
 function keys(event:KeyboardEvent<HTMLDialogElement>){
  if(event.key==="ArrowLeft"){event.preventDefault();step(-1);}
  if(event.key==="ArrowRight"){event.preventDefault();step(1);}
 }
 function failedSlot(slot:string){setFailed(old=>({...old,[slot]:true}));}
 function open(i:number){setSelected(i);dialog.current?.showModal();}
 const heading=(i:number)=>content.sections[i]?.heading??c.gallery;
 return <main id="main-content" className="page"><div className="container">
  <nav className="breadcrumbs" aria-label={t.labels.breadcrumbs}><ol><li><Link href={hrefFor(locale,"")}>{t.nav.home}</Link></li><li aria-current="page">{content.title}</li></ol></nav>
  <div className={styles.layout}>
   <header className={styles.hero}>
    <div className={styles.heroMedia}><Image src={hero.src} alt="" fill priority unoptimized={!hero.illustrative} sizes="100vw" className={styles.cover} onError={()=>failedSlot("projects-hero")}/></div>
    <div className={styles.heroCopy}><p className={styles.kicker}>STAIGER BG</p><h1>{content.title}</h1><p>{content.lead}</p>
     <a className="button button--primary" href="#project-gallery">{c.gallery} ↓</a></div>
    {hero.illustrative&&<span className={styles.caption}>{c.illustration}</span>}
   </header>
   <section id="project-gallery" className={styles.gallery}><p className={styles.kicker}>STAIGER BG / 01</p><h2>{c.gallery}</h2>
    <div className={styles.grid}>{images.map((image,i)=><article key={i} className={styles.card}>
     <button type="button" className={styles.imageButton} onClick={()=>open(i)} aria-label={c.open+": "+heading(i)}>
      {i===2&&image.illustrative?<ProjectTruckImage src={image.src} onError={()=>failedSlot("projects-"+i)}/>:<Image src={image.src} alt="" fill unoptimized={!image.illustrative} sizes="(max-width: 760px) 100vw, 33vw" className={styles.cover} onError={()=>failedSlot("projects-"+i)}/>}
      <span className={styles.zoom} aria-hidden="true">↗</span>
      {image.illustrative&&<span className={styles.caption}>{c.illustration}</span>}
     </button>
     <div className={styles.cardBody}><span className={styles.number} aria-hidden="true">{String(i+1).padStart(2,"0")}</span>
      <h3>{heading(i)}</h3><p>{content.sections[i]?.body}</p>
     </div>
    </article>)}</div>
   </section>
   {content.sections.length>count&&<section className={styles.more}>{content.sections.slice(count).map((section,i)=><article key={i}><h2>{section.heading}</h2><p>{section.body}</p></article>)}</section>}
   <section className={styles.contact}><h2>{c.contact}</h2><div className={styles.actions}>
    <a className="button button--primary" href={"mailto:"+contacts.officeEmail+"?subject="+encodeURIComponent(c.contact)}>{c.email} →</a>
    <Link className="button button--secondary" href={hrefFor(locale,"/contacts")}>{t.nav.contacts}</Link>
   </div></section>
  </div>
  <dialog ref={dialog} className={styles.dialog} onKeyDown={keys} aria-label={c.gallery}>
   <div className={styles.dialogHeader}><strong>{heading(selected)}</strong><button type="button" onClick={()=>dialog.current?.close()} aria-label={c.close}>×</button></div>
   <div className={styles.large}>{selected===2&&images[selected].illustrative?<ProjectTruckImage src={images[selected].src} contained alt={heading(selected)} onError={()=>failedSlot("projects-"+selected)}/>:<Image src={images[selected].src} alt={heading(selected)} fill unoptimized={!images[selected].illustrative} sizes="90vw" className={styles.contain} onError={()=>failedSlot("projects-"+selected)}/>}</div>
   <div className={styles.dialogNav}><button type="button" onClick={()=>step(-1)}>{c.prev}</button><span aria-live="polite">{selected+1} / {count}</span><button type="button" onClick={()=>step(1)}>{c.next}</button></div>
   {images[selected].illustrative&&<p className={styles.dialogNote}>{c.illustration}</p>}
  </dialog>
 </div></main>;
}
