import {SitePageViews} from "./site-page-views";
import Image from "next/image";
import Link from "next/link";
import type {SupabaseClient} from "@supabase/supabase-js";
import {hrefFor} from "@/lib/routes";
import styles from "./site-pages-dashboard.module.css";

const pages=[
 {slug:"home",name:"Начална страница",fallback:"/images/demo/slides/sales.webp",publicPath:"",edit:"home-hero"},
 {slug:"about",name:"За нас",fallback:"/images/about-editorial/about-diverse-hero.webp",publicPath:"/about",edit:"about"},
 {slug:"service",name:"Сервиз",fallback:"/images/service-editorial/service-hero.webp",publicPath:"/service",edit:"service"},
 {slug:"transport",name:"Транспорт",fallback:"/images/transport-editorial/transport-white-lowloader.webp",publicPath:"/transport",edit:"transport"},
 {slug:"projects",name:"Проекти",fallback:"/images/projects-editorial/project-hero.webp",publicPath:"/projects",edit:"projects"},
] as const;
type Page=typeof pages[number];
type Status={label:string;kind:"draft"|"live"|"initial"|"unknown"};
type RecordInfo={draft?:unknown;published?:unknown;version?:number;publishedVersion?:number|null};
type Card={page:Page;status:Status;image:string};
function statusOf(record:RecordInfo|null,error:boolean):Status{
 if(error||!record)return {label:"Няма данни",kind:"unknown"};
 if(record.draft&&JSON.stringify(record.draft)!==JSON.stringify(record.published))
  return {label:"Има чернова",kind:"draft"};
 if(record.published)return {label:"Публикувано съдържание",kind:"live"};
 return {label:"Начално съдържание",kind:"initial"};
}
async function loadCard(client:SupabaseClient,page:Page):Promise<Card>{
 let image:string=page.fallback;
 try{
  if(page.slug==="home"){
   const {data,error}=await client.rpc("site_hero_admin",{p_action:"read",p_version:null,p_content:null,p_restore:null});
   const record=data as (RecordInfo & {published?:{slides?:Record<string,{imageKey?:string|null}>}|null})|null;
   if(record?.published?.slides?.sales?.imageKey)
    image="/api/site-hero-image?slide=sales&v="+String(record.publishedVersion??record.version??0);
   return {page,image,status:statusOf(record,!!error)};
  }
  const {data,error}=await client.rpc("admin_site_page",{p_action:"read",p_slug:page.slug,p_version:null,p_content:null});
  const record=data as RecordInfo|null;
  if(page.slug==="service"||page.slug==="transport"||page.slug==="projects"){
   const slot=page.slug+"-hero";
   const photo=await client.rpc("admin_showcase_photo",{p_action:"read",p_slot:slot,p_version:null,p_key:null});
   if(!photo.error&&photo.data?.published)
    image="/api/public-showcase-photos?page="+page.slug+"&slot="+slot+"&v="+String(photo.data.version??0);
  }
  return {page,image,status:statusOf(record,!!error)};
 }catch{return {page,image,status:{label:"Няма данни",kind:"unknown"}};}
}
export async function SitePagesDashboard({client}:{client:SupabaseClient}){
 const cards=await Promise.all(pages.map(page=>loadCard(client,page)));
 return <div className={styles.dashboard}>
  <header className={styles.heading}><div><p className={styles.eyebrow}>Уебсайт</p><h1>Страници на сайта</h1>
   <p>Изберете страница по изображението, за да редактирате нейното съдържание.</p></div>
   <Link className={styles.secondary} href={hrefFor("bg","") } target="_blank" rel="noreferrer">Отвори сайта ↗</Link>
  </header>
    <SitePageViews
    rows={cards.map(({page,status})=>({
      name:page.name,
      editHref:"/admin/workspace/pages/"+page.edit,
      publicHref:hrefFor("bg",page.publicPath),
      status:status.label
    }))}
    tools={<nav className={styles.toolbarLinks} aria-label="Настройки на сайта">
      <Link className={styles.secondary} href="/admin/workspace/pages/site-settings">Хедър, футър и контакти</Link>
      <Link className={styles.secondary} href="/admin/workspace/pages/branding">Брандиране</Link>
      <Link className={styles.secondary} href="/admin/workspace/pages/navigation">Меню и футър</Link>
      <Link className={styles.secondary} href="/admin/workspace/pages/image-library">Библиотека със снимки</Link>
      <Link className={styles.secondary} href="/admin/workspace/pages/holiday">Празнична визия</Link>
    </nav>}
  >
  <div className={styles.actions}><Link className={styles.primary} href="/admin/workspace/pages/custom/new">+ Създай страница</Link>
   <Link className={styles.secondary} href="/admin/workspace/pages/custom">Управление на добавените</Link></div>
  <div className={styles.grid}>
   {cards.map(({page,status,image})=><article key={page.slug} className={styles.card} data-home={page.slug==="home"}>
    <Link className={styles.cover} href={"/admin/workspace/pages/"+page.edit} aria-label={"Редактирай · "+page.name}>
     <Image src={image} alt="" fill unoptimized sizes="(max-width: 760px) 100vw, 45vw"/>
    </Link>
    <div className={styles.body}>
     <div className={styles.title}><h2>{page.name}</h2><span className={styles.badge} data-kind={status.kind}>{status.label}</span></div>
     <div className={styles.actions}>
      <Link className={styles.primary} href={"/admin/workspace/pages/"+page.edit}>Редактирай</Link>
      <Link className={styles.secondary} href={hrefFor("bg",page.publicPath)} target="_blank" rel="noreferrer">Виж сайта ↗</Link>
     </div>
    </div>
   </article>)}
  </div>
  </SitePageViews>
  <p className={styles.note}>Статусът показва черновата на текста. Снимките се публикуват отделно в редактора.</p>
 </div>;
}
