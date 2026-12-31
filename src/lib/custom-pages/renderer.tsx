import type {Locale} from "@/config/locales";
import {photoAlt,type CustomContent} from "./model";
import {imageSrc,linkOk} from "./blocks";
import styles from "./renderer.module.css";
function Photo({src,slug,alt}:{src:string;slug?:string;alt:string}){
 // eslint-disable-next-line @next/next/no-img-element
 return <img src={imageSrc(src,slug)} alt={alt} className={styles.photo}/>;
}
function Paragraphs({body}:{body:string}){
 return <>{body.split(/\n\s*\n/).filter(Boolean).map((p,i)=><p key={i} className={styles.paragraph}>{p}</p>)}</>;
}
const ui:Record<Locale,{gallery:string;activities:string;service:string;contact:string}>={
 bg:{gallery:"Галерия",activities:"Нашите дейности",service:"Услуги",contact:"Контакти"},
 en:{gallery:"Gallery",activities:"Our activities",service:"Services",contact:"Contact"},
 el:{gallery:"Συλλογή",activities:"Οι δραστηριότητές μας",service:"Υπηρεσίες",contact:"Επικοινωνία"},
 sr:{gallery:"Galerija",activities:"Naše delatnosti",service:"Usluge",contact:"Kontakt"}
};
export function PageView({content,locale,slug,preview=false}:{content:CustomContent;locale:Locale;slug?:string;preview?:boolean}){
 const t=content.texts[locale], copy=ui[locale], template=content.template??"standard";
 const blocks=(content.blocks??[]).filter(b=>b.visible);
 function words(b:typeof blocks[number]){
  const x=b.texts[locale];
  return <div className={styles.words}>{(x.title||preview)&&<h2>{x.title||"Заглавие на блока"}</h2>}{x.lead&&<p>{x.lead}</p>}
   <Paragraphs body={x.body}/>
   {b.kind==="contact"&&linkOk(b.url)&&<a className={styles.cta} href={b.url}>{x.title||copy.contact} →</a>}
  </div>;
 }
 const stories=blocks.filter(b=>b.kind!=="contact");
 const contacts=blocks.filter(b=>b.kind==="contact");
 return <article className={styles.page} data-template={template}>
  <header className={styles.hero} data-image={!!content.cover}>
   {content.cover&&<div className={styles.heroMedia}><Photo src={content.cover} slug={slug} alt={photoAlt(content,content.cover,locale)}/></div>}
   <div className={styles.heading}><p className={styles.kicker}>STAIGER BG</p>
    <h1>{t.title||"Заглавие"}</h1>{t.lead&&<p>{t.lead}</p>}{preview&&!content.cover&&<small className={styles.hint}>Добави горна снимка</small>}</div>
  </header>
  {t.body&&<section className={styles.intro}><Paragraphs body={t.body}/></section>}
  {stories.length>0&&<section className={styles.content}>
   <p className={styles.kicker}>STAIGER BG / 01</p>
   <h2 className={styles.sectionTitle}>{template==="gallery"?copy.gallery:template==="service"?copy.service:copy.activities}</h2>
   <div className={styles.stories}>{stories.map((b,i)=>{
    const image=b.images[0];
    if(b.kind==="gallery")return <article className={styles.galleryBlock} key={b.id}>
      {words(b)}<div className={styles.gallery}>{b.images.map((s,n)=><Photo key={s+n} src={s} slug={slug} alt={photoAlt(content,s,locale)}/>)}{preview&&!b.images.length&&[1,2,3].map(n=><div key={n} className={styles.placeholder}>Снимка {n}</div>)}</div>
    </article>;
    return <article className={styles.story} data-side={b.kind==="image-right"?"right":b.kind==="image-left"?"left":"text"} key={b.id}>
     {image?<div className={styles.storyMedia}><Photo src={image} slug={slug} alt={photoAlt(content,image,locale)}/></div>:
      preview&&(b.kind==="image-left"||b.kind==="image-right")?<div className={styles.storyMedia}><div className={styles.placeholder}>Добави снимка</div></div>:null}
     <div className={styles.storyCopy}><span className={styles.number}>{String(i+1).padStart(2,"0")}</span>{words(b)}</div>
    </article>;
   })}</div>
  </section>}
  {contacts.map(b=><section className={styles.contact} key={b.id}>{words(b)}{preview&&!b.url&&<small>Добави връзка за контакта</small>}</section>)}
 </article>;
}
