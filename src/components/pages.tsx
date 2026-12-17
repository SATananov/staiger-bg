import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { Locale } from "@/config/locales";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import { HeroSlider } from "@/components/hero-slider";
import { BrandPlaceholder, VisualMedia } from "@/components/visuals";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { getCategories,getCategory,getMachine,getMachines } from "@/services/catalog";
import { readLegacyCatalog, legacyCategories } from "@/services/legacy-catalog/server";
import { offerMachine, offerCardMachine, reviewedPhotos, pageOffers, selectOffers, type LegacySnapshot } from "@/services/legacy-catalog/model";
import { contacts, servicesFor } from "@/services/company";
import { Breadcrumbs,Button,CatalogFilters,Container,EmptyState,publicCopy,SectionHeading,ServiceCard,SpecificationTable } from "@/components/ui";

import { CloudCatalogGrid } from "@/components/cloud-catalog-grid";
import { readEnabledCloudCatalog, readCloudOfferGallery } from "@/services/cloud-catalog/ui-server";
import { cloudCategories, findCloudOffer, hydrateCloudCategories, hydrateCloudHome } from "@/services/cloud-catalog/ui-model";
import { CategoryCollection, MachineCollection } from "@/components/public-catalog-collections";

type Search = Record<string,string|string[]|undefined>;
const param=(query:Search,key:string):string=>{const value=query[key];return typeof value==="string"?value:"";};
const legacyLabels={
 bg:{featured:"Предложения от каталога",results:"Предложения",title:"По наименование",missing:"Няма налична снимка"},
 en:{featured:"Equipment from the catalogue",results:"Offers",title:"By name",missing:"No photo available"},
 el:{featured:"Εξοπλισμός καταλόγου",results:"Προσφορές",title:"Κατά όνομα",missing:"Δεν υπάρχει φωτογραφία"},
 sr:{featured:"Ponude iz kataloga",results:"Ponude",title:"Po nazivu",missing:"Nema fotografije"},
} as const;
function LegacyGrid({snapshot,kind,locale,categories,category,query={}}:{snapshot:LegacySnapshot;kind:CatalogKind;locale:Locale;categories:EquipmentCategory[];category?:string;query?:Search}){
 const t=getDictionary(locale),q=param(query,"q").slice(0,120),requested=param(query,"category"),selected=category??(categories.some(c=>c.slug===requested)?requested:""),sort=param(query,"sort")==="title"?"title":"";
 const result=pageOffers(selectOffers(snapshot,kind,selected||undefined,q,sort,locale),param(query,"page"));
 const root=kind==="sales"?"/sales":"/rentals",action=hrefFor(locale,category?`${root}/category/${category}`:root);
 const href=(page:number)=>{const p=new URLSearchParams();if(q)p.set("q",q);if(!category&&selected)p.set("category",selected);if(sort)p.set("sort",sort);if(page>1)p.set("page",String(page));return `${action}${p.size?`?${p}`:""}`;};
 return <><form className="catalog-filters" action={action} method="get"><label className="filter-search"><span>{t.actions.search}</span><input name="q" type="search" defaultValue={q} maxLength={120}/></label>{!category&&<label><span>{t.labels.categories}</span><select name="category" defaultValue={selected}><option value="">{t.labels.allCategories}</option>{categories.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>}<label><span>{t.labels.sort}</span><select name="sort" defaultValue={sort}><option value="">{t.labels.recommended}</option><option value="title">{legacyLabels[locale].title}</option></select></label><button className="button button--secondary" type="submit">{t.actions.search}</button></form><p>{legacyLabels[locale].results}: {result.total}</p>{result.items.length?<MachineCollection machines={result.items.map(o=>offerCardMachine(o,locale))} locale={locale} className="catalog-categories"/>:<EmptyState title={publicCopy[locale].noOffers} description={publicCopy[locale].contactOffer}/>}<nav className="pagination" aria-label={t.labels.pages}>{result.page>1?<Link href={href(result.page-1)}>←</Link>:<span aria-disabled="true">←</span>}<p>{result.page} / {result.pages}</p>{result.page<result.pages?<Link href={href(result.page+1)}>→</Link>:<span aria-disabled="true">→</span>}</nav></>;
}
const loadingLabel = {
  bg: "Зареждане на каталога…",
  en: "Loading the catalogue…",
  el: "Φόρτωση καταλόγου…",
  sr: "Učitavanje kataloga…",
} satisfies Record<Locale, string>;

function CatalogLoading({locale}:{locale:Locale}) {
  return <div className="catalog-loading"><p role="status">{loadingLabel[locale]}</p><div className="category-grid catalog-loading__grid" aria-hidden="true">{Array.from({length:4},(_,i)=><span className="catalog-loading__card" key={i}/>)}</div></div>;
}

async function HomePageContent({locale}:{locale:Locale}) {
  const cloud=await readEnabledCloudCatalog(locale),snapshot=cloud?null:await readLegacyCatalog(),t=getDictionary(locale),services=servicesFor(locale);
  const hydrated=cloud?await hydrateCloudHome(cloud,locale,readCloudOfferGallery):null;
  const sales=hydrated?.sales??(snapshot?legacyCategories(snapshot,"sales",locale):getCategories("sales",locale));
  const rentals=hydrated?.rentals??(snapshot?legacyCategories(snapshot,"rentals",locale):getCategories("rentals",locale));
  const featured=snapshot?[...selectOffers(snapshot,"sales").filter(o=>reviewedPhotos(o).length).slice(0,4),...selectOffers(snapshot,"rentals").filter(o=>reviewedPhotos(o).length).slice(0,4)]:[];
  const featuredMachines=hydrated?.featuredMachines??featured.map(o=>offerCardMachine(o,locale));
  return <>
  <section className="section section--soft section--rentals"><Container><SectionHeading eyebrow={t.home.rentalsLead} title={t.labels.rentalsTitle}/><CategoryCollection categories={rentals} locale={locale}/><div className="section-action"><Button href={hrefFor(locale,"/rentals")}>{t.actions.rentals}</Button></div></Container></section>
  <section className="section section--sales"><Container><SectionHeading eyebrow={t.home.salesLead} title={t.labels.salesTitle}/><CategoryCollection categories={snapshot||cloud?sales:sales.slice(0,8)} locale={locale} className="category-grid--featured"/><div className="section-action"><Button href={hrefFor(locale,"/sales")} variant="secondary">{t.actions.sales} →</Button></div></Container></section>
  <section className="section"><Container><SectionHeading title={snapshot||cloud?legacyLabels[locale].featured:t.home.latest}/>{featuredMachines.length?<MachineCollection machines={featuredMachines} locale={locale}/>:<div className="offer-empty"><EmptyState title={publicCopy[locale].noOffers} description={publicCopy[locale].contactOffer}/><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact} →</Button></div>}</Container></section>
  <section className="section section--navy"><Container><SectionHeading title={t.home.services}/><div className="service-grid">{services.map(s=><ServiceCard key={s.id} {...s} locale={locale}/>)}</div></Container></section>
  <section className="section section--soft public-why"><Container><SectionHeading title={publicCopy[locale].why} lead={publicCopy[locale].whyLead}/><div className="about-facts public-directions">{[{title:t.nav.sales,description:t.pages.aboutRental,href:"/sales"},{title:t.nav.rentals,description:t.home.rentalsLead,href:"/rentals"},{title:t.nav.service,description:t.pages.aboutService,href:"/service"},{title:t.nav.transport,description:t.pages.aboutTransport,href:"/transport"}].map(item=><article key={item.href}><h2>{item.title}</h2><p>{item.description}</p><Link className="text-link" href={hrefFor(locale,item.href)}>{t.actions.learnMore} →</Link></article>)}</div></Container></section></>;
}

export function HomePage({locale}:{locale:Locale}) {
  return <main id="main-content"><HeroSlider locale={locale}/><Suspense fallback={<section className="section section--soft section--rentals"><Container><CatalogLoading locale={locale}/></Container></section>}><HomePageContent locale={locale}/></Suspense></main>;
}
async function CatalogPageContent({locale,kind,query}:{locale:Locale;kind:CatalogKind;query:Search}) {
  const cloud=await readEnabledCloudCatalog(locale),snapshot=cloud?null:await readLegacyCatalog(),t=getDictionary(locale),cats=cloud?await hydrateCloudCategories(cloud,cloudCategories(cloud,kind),readCloudOfferGallery):snapshot?legacyCategories(snapshot,kind,locale):getCategories(kind,locale),root=kind==="sales"?"/sales":"/rentals";
  return <div className="catalog-layout"><aside className="catalog-sidebar"><h2>{t.labels.categories}</h2><ul>{cats.map(c=><li key={c.id}><Link href={hrefFor(locale,`${root}/category/${c.slug}`)}>{c.name}</Link></li>)}</ul></aside><div className="catalog-main"><CategoryCollection categories={cats} locale={locale} className="catalog-categories"/>{cloud?<CloudCatalogGrid catalog={cloud} kind={kind} locale={locale} categories={cats} query={query}/>:snapshot?<LegacyGrid snapshot={snapshot} kind={kind} locale={locale} categories={cats} query={query}/>:<><CatalogFilters categories={cats} locale={locale}/><EmptyState title={publicCopy[locale].noOffers} description={publicCopy[locale].contactOffer}/></>}</div></div>;
}

export function CatalogPage({locale,kind,query={}}:{locale:Locale;kind:CatalogKind;query?:Search}) {
  const t=getDictionary(locale),title=kind==="sales"?t.labels.salesTitle:t.labels.rentalsTitle;
  return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:title}]}/><SectionHeading level="h1" eyebrow={t.labels.categories} title={title} lead={t.home.intro}/><Suspense fallback={<CatalogLoading locale={locale}/>}><CatalogPageContent locale={locale} kind={kind} query={query}/></Suspense></Container></main>;
}
export async function CategoryPage({locale,kind,slug,query={}}:{locale:Locale;kind:CatalogKind;slug:string;query?:Search}) {
  const cloud=await readEnabledCloudCatalog(locale),snapshot=cloud?null:await readLegacyCatalog(),t=getDictionary(locale),category=cloud?cloudCategories(cloud,kind).find(c=>c.slug===slug):snapshot?legacyCategories(snapshot,kind,locale).find(c=>c.slug===slug):getCategory(kind,slug,locale);if(!category)notFound();const root=kind==="sales"?"/sales":"/rentals";
  return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:kind==="sales"?t.nav.sales:t.nav.rentals,href:hrefFor(locale,root)},{label:category.name}]}/><SectionHeading level="h1" eyebrow={kind==="sales"?t.nav.sales:t.nav.rentals} title={category.name} lead={category.description??undefined}/>{cloud?<CloudCatalogGrid catalog={cloud} kind={kind} locale={locale} categories={[category]} category={slug} query={query}/>:snapshot?<><LegacyGrid snapshot={snapshot} kind={kind} locale={locale} categories={[category]} category={slug} query={query}/></>:<>{getMachines(kind,category.id).length>0?<><CatalogFilters categories={[category]} locale={locale}/><MachineCollection machines={getMachines(kind,category.id)} locale={locale}/></>:<EmptyState title={publicCopy[locale].noOffers} description={publicCopy[locale].contactOffer}/>}</>}</Container></main>;
}
export async function MachinePage({locale,kind,id,specification=false}:{locale:Locale;kind:CatalogKind;id:string;specification?:boolean}) {
  const cloud=await readEnabledCloudCatalog(locale),snapshot=cloud?null:await readLegacyCatalog(),cloudOffer=cloud?findCloudOffer(cloud,kind,id):undefined,offer=snapshot?.offers.find(o=>o.kind===kind&&o.id===id),t=getDictionary(locale),machine=cloud?(cloudOffer?{...cloudOffer.machine,images:await readCloudOfferGallery(cloudOffer)}:null):snapshot?(offer?offerMachine(offer,locale):null):getMachine(kind,id),root=kind==="sales"?"/sales":"/rentals";
  if((snapshot||cloud)&&!machine)notFound();
  if(!machine)return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:kind==="sales"?t.nav.sales:t.nav.rentals,href:hrefFor(locale,root)},{label:specification?t.labels.specs:publicCopy[locale].noOffers}]}/><SectionHeading level="h1" title={specification?t.labels.specs:publicCopy[locale].noOffers}/><div className="detail-layout"><BrandPlaceholder className="detail-placeholder"/><EmptyState title={publicCopy[locale].noOffers} description={publicCopy[locale].contactOffer}/></div></Container></main>;
  const category=cloud?cloudCategories(cloud,kind).find(c=>c.id===machine.categoryId):snapshot?legacyCategories(snapshot,kind,locale).find(c=>c.id===machine.categoryId):undefined;
  const primaryImages=offer?offerCardMachine(offer,locale).images:machine.images;
  return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:kind==="sales"?t.nav.sales:t.nav.rentals,href:hrefFor(locale,root)},...(category?[{label:category.name,href:hrefFor(locale,`${root}/category/${category.slug}`)}]:[]),{label:machine.title}]}/><SectionHeading level="h1" title={machine.title}/><div className="detail-layout"><div>{primaryImages.length?<VisualMedia key={`${machine.kind}-${machine.id}`} images={primaryImages.map(image=>({...image,demo:machine.isDemonstration}))} locale={locale} watermark="auto" className="machine-gallery"/>:<BrandPlaceholder className="detail-placeholder"/>}</div><div>{machine.description&&<p>{machine.description}</p>}<h2>{t.labels.specs}</h2><SpecificationTable specifications={machine.specifications} locale={locale}/>{machine.documents.length>0&&<ul className="machine-documents">{machine.documents.map(doc=><li key={doc.href}><a href={doc.href}>{doc.title} ↓</a></li>)}</ul>}<Button href={hrefFor(locale,"/contacts")}>{t.actions.contact}</Button></div></div></Container></main>;
}
export function ServicePage({locale,mobile=false}:{locale:Locale;mobile?:boolean}) { const t=getDictionary(locale),services=servicesFor(locale);return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:t.nav.service}]}/><SectionHeading level="h1" title={mobile?t.pages.mobileService:t.nav.service}/><div className="service-intro"><BrandPlaceholder className="service-visual"/><div><h2>{t.actions.contact}</h2><p>{mobile?t.pages.mobileServiceDescription:t.pages.serviceDescription}</p><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact}</Button></div></div><div className="service-grid">{services.filter(s=>mobile?s.id==="mobile-service":s.id!=="transport").map(s=><ServiceCard key={s.id} {...s} locale={locale}/>)}</div><div className="contact-strip"><h2>{t.actions.contact}</h2><a href={`tel:${contacts.servicePhone.replaceAll(" ","")}`}>{contacts.servicePhone}</a><a href={`tel:${contacts.mobileServicePhone.replaceAll(" ","")}`}>{contacts.mobileServicePhone}</a></div></Container></main>; }

export function InfoPage({locale,title,description,image}:{locale:Locale;title:string;description:string;image?:"transport"|"projects"}) {const t=getDictionary(locale);return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:title}]}/><SectionHeading level="h1" title={title}/>{image?<div className="service-intro"><BrandPlaceholder className="service-visual"/><div><h2>{title}</h2><p>{description}</p><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact}</Button></div></div>:<div className="public-contact-panel"><p>{publicCopy[locale].legal}</p><a className="button button--primary" href={`mailto:${contacts.officeEmail}`}>{publicCopy[locale].email}</a></div>}</Container></main>; }
export function AboutPage({locale}:{locale:Locale}) { const t=getDictionary(locale);return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:t.nav.about}]}/><SectionHeading level="h1" eyebrow={t.home.aboutLead} title={t.pages.aboutTitle} lead={t.pages.aboutIntro}/><div className="about-facts"><article><h2>{t.nav.rentals} &amp; {t.nav.sales}</h2><p>{t.pages.aboutRental}</p></article><article><h2>{t.pages.transport}</h2><p>{t.pages.aboutTransport}</p></article><article><h2>{t.nav.service}</h2><p>{t.pages.aboutService}</p></article></div><div className="public-contact-panel"><BrandPlaceholder className="about-visual"/><div><h2>{t.brand.slogan}</h2><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact}</Button></div></div></Container></main>; }
export function ContactsPage({locale}:{locale:Locale}) { const t=getDictionary(locale);return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:t.nav.contacts}]}/><SectionHeading level="h1" title={t.nav.contacts}/><div className="contact-grid"><article><h2>{t.contact.rentals}</h2><a href={`tel:${contacts.rentalsPhone.replaceAll(" ","")}`}>{contacts.rentalsPhone}</a></article><article><h2>{t.contact.sales}</h2><a href={`tel:${contacts.salesPhone.replaceAll(" ","")}`}>{contacts.salesPhone}</a></article><article><h2>{t.contact.service}</h2><a href={`tel:${contacts.servicePhone.replaceAll(" ","")}`}>{contacts.servicePhone}</a><a href={`tel:${contacts.mobileServicePhone.replaceAll(" ","")}`}>{contacts.mobileServicePhone}</a></article><article><h2>{t.contact.office}</h2><a href={`mailto:${contacts.officeEmail}`}>{contacts.officeEmail}</a><p>{t.contact.sofia}</p></article><article><h2>{t.contact.serviceEmail}</h2><a href={`mailto:${contacts.serviceEmail}`}>{contacts.serviceEmail}</a><p>{t.contact.kardzhali}</p></article></div><div className="public-contact-panel"><div><h2>{publicCopy[locale].email}</h2><p>{publicCopy[locale].emailBody}</p></div><a className="button button--primary" href={`mailto:${contacts.officeEmail}`}>{publicCopy[locale].email} →</a></div></Container></main>; }
