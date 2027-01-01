import Image from "next/image";
import { CatalogEmptyState, CatalogPagination, CatalogUnavailable } from "@/components/catalog/catalog-results-state";
import { catalogHasFilters } from "@/services/catalog-result-state";
import { homeCategoryTeasers, homeCoverCandidates, homeServiceImage, homeEditorialCover } from "@/services/industrial-home";
import {homePhoneHref} from "@/lib/site-content/home-presentation";
import { HomeAboutPhoto } from "./home-about-photo";
import { readSiteSettings } from "@/lib/site-settings-public";
import { defaultSiteSettings } from "@/lib/site-settings";
import { HomeFinder } from "@/components/site/home-finder";
import styles from "./industrial-home.module.css";
import catalogStyles from "../catalog/catalog-landing.module.css";
import { CatalogSmartSearch } from "@/components/catalog/catalog-smart-search";
import { buildCatalogFacets, facetsFor, parseCatalogFilters, matchesCatalogFilters, appendCatalogFilters, orderCatalogCategories, catalogCategoryCounts } from "@/services/catalog-smart-filters";
import { CatalogLanding } from "@/components/catalog/catalog-landing";
import { RentalGuide } from "@/components/rental-documents/rental-guide";
import { rentalGuideCopy } from "@/components/rental-documents/rental-guide-copy";
import {ContactDirectory} from "@/components/company/contact-directory";
import {SiteContentPage} from "@/components/site/site-content-page";
import {publishedPage} from "@/lib/site-content/public";
import {defaultPages} from "@/lib/site-content/defaults";
import { DeferredCloudCategories, DeferredCloudMachines } from "@/components/catalog/deferred-cloud-collection";
import { cloudCoverCandidates } from "@/services/cloud-catalog/cover-candidates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, Suspense } from "react";
import {publishedHero} from "@/lib/site-content/hero-public";
import {homeSectionOrder} from "@/lib/site-content/home-layout";
import type { Locale } from "@/config/locales";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import { HeroSliderServer as HeroSlider } from "@/components/site/hero-slider-server";
import { MachineExperience } from "@/components/catalog/machine-experience";
import { relatedCatalogMachines } from "@/services/industrial-machine";
import { BrandPlaceholder } from "@/components/shared/visuals";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import { getCategories,getCategory,getMachine,getMachines } from "@/services/catalog";
import { readLegacyCatalog, legacyCategories } from "@/services/legacy-catalog/server";
import { offerMachine, offerCardMachine, reviewedPhotos, pageOffers, selectOffers, type LegacySnapshot } from "@/services/legacy-catalog/model";
import { contacts, servicesFor } from "@/services/company";
import { Breadcrumbs,Button,CatalogFilters,Container,EmptyState,publicCopy,SectionHeading,ServiceCard } from "@/components/shared/ui";

import { CloudCatalogGrid } from "@/components/catalog/cloud-catalog-grid";
import { readEnabledCloudCatalog, readCloudOfferGallery, readEnabledCloudNavigation } from "@/services/cloud-catalog/ui-server";
import { cloudCategories, findCloudOffer, selectCloudOffers } from "@/services/cloud-catalog/ui-model";
import { CategoryCollection, MachineCollection } from "@/components/catalog/public-catalog-collections";

type Search = Record<string,string|string[]|undefined>;
const param=(query:Search,key:string):string=>{const value=query[key];return typeof value==="string"?value:"";};
const legacyLabels={
 bg:{featured:"Предложения от каталога",results:"Предложения",title:"По наименование",missing:"Няма налична снимка"},
 en:{featured:"Equipment from the catalogue",results:"Offers",title:"By name",missing:"No photo available"},
 el:{featured:"Εξοπλισμός καταλόγου",results:"Προσφορές",title:"Κατά όνομα",missing:"Δεν υπάρχει φωτογραφία"},
 sr:{featured:"Ponude iz kataloga",results:"Ponude",title:"Po nazivu",missing:"Nema fotografije"},
} as const;
function LegacyGrid({snapshot,kind,locale,categories,category,query={}}:{snapshot:LegacySnapshot;kind:CatalogKind;locale:Locale;categories:EquipmentCategory[];category?:string;query?:Search}){
 const q=param(query,"q").slice(0,120),requested=param(query,"category"),selected=category??(categories.some(c=>c.slug===requested)?requested:""),sort=param(query,"sort")==="title"?"title":"";
 const index=buildCatalogFacets(categories,snapshot.offers.filter(o=>o.kind===kind).map(o=>offerMachine(o,locale)),locale);
 const active=parseCatalogFilters(query,facetsFor(index,selected));
 const result=pageOffers(selectOffers(snapshot,kind,selected||undefined,q,sort,locale).filter(o=>matchesCatalogFilters(offerMachine(o,locale),active)),param(query,"page"));
 const root=kind==="sales"?"/sales":"/rentals",action=hrefFor(locale,category?`${root}/category/${category}`:root);
 const href=(page:number)=>{const p=new URLSearchParams();if(q)p.set("q",q);if(!category&&selected)p.set("category",selected);if(sort)p.set("sort",sort);appendCatalogFilters(p,active);if(page>1)p.set("page",String(page));return `${action}${p.size?`?${p}`:""}`;};
 return <>{category&&<CatalogSmartSearch key={JSON.stringify(query)} locale={locale} categories={categories} query={query} index={index} action={action} selected={selected} fixedCategory/>}<p>{legacyLabels[locale].results}: {result.total}</p>{result.items.length?<MachineCollection machines={result.items.map(o=>offerCardMachine(o,locale))} locale={locale} className="catalog-categories" catalogOnly/>:<CatalogEmptyState locale={locale} filtered={catalogHasFilters(query,Boolean(category),active.length)} resetHref={action}/>}<CatalogPagination locale={locale} page={result.page} pages={result.pages} href={href}/></>;
}
const loadingLabel = {
  bg: "Зареждане на каталога…",
  en: "Loading the catalogue…",
  el: "Φόρτωση καταλόγου…",
  sr: "Učitavanje kataloga…",
} satisfies Record<Locale, string>;

const visualCopy = {
  bg: { representative: "Изображенията са представителни." },
  en: { representative: "Images are illustrative." },
  el: { representative: "Οι εικόνες είναι ενδεικτικές." },
  sr: { representative: "Slike su ilustrativne." },
} satisfies Record<Locale, { representative: string }>;

function CatalogLoading({locale}:{locale:Locale}) {
  return <div className="catalog-loading"><p role="status">{loadingLabel[locale]}</p><div className="category-grid catalog-loading__grid" aria-hidden="true">{Array.from({length:4},(_,i)=><span className="catalog-loading__card" key={i}/>)}</div></div>;
}

// The editorial category cards can render from navigation data alone.
async function HomeCloudCategories({categories,locale,className=""}:{categories:EquipmentCategory[];locale:Locale;className?:string}) {
  const needsCovers=categories.some(c=>!homeEditorialCover(c.slug));
  const cloud=needsCovers?await readEnabledCloudCatalog(locale):null;
  return cloud && cloud!=="unavailable"?<DeferredCloudCategories categories={categories} candidates={homeCoverCandidates(cloudCoverCandidates(cloud,categories),categories)} locale={locale} className={className}/>:<CategoryCollection categories={categories} locale={locale} className={className}/>;
}
async function HomeCloudFeatured({locale}:{locale:Locale}) {
  const cloud=await readEnabledCloudCatalog(locale);
  if(!cloud)return null;
  if(cloud==="unavailable")return <CatalogUnavailable locale={locale}/>;
  const machines=[...selectCloudOffers(cloud,"rentals",undefined,"","",locale).slice(0,4),...selectCloudOffers(cloud,"sales",undefined,"","",locale).slice(0,4)].map(o=>o.machine);
  return machines.length?<section className="section"><Container><SectionHeading title={legacyLabels[locale].featured}/><DeferredCloudMachines machines={machines} locale={locale}/></Container></section>:null;
}
async function HomePageContent({locale}:{locale:Locale}) {
  const navigation=await readEnabledCloudNavigation(locale),snapshot=navigation?null:await readLegacyCatalog(),t=getDictionary(locale),services=servicesFor(locale);
  const navigationCategories=(kind:CatalogKind):EquipmentCategory[]=>(navigation==="unavailable"?[]:navigation?.[kind]??[]).map(c=>({...c,kind}));
  const sales=homeCategoryTeasers(navigation?navigationCategories("sales"):(snapshot?legacyCategories(snapshot,"sales",locale):getCategories("sales",locale)),"sales");
  const rentals=homeCategoryTeasers(navigation?navigationCategories("rentals"):(snapshot?legacyCategories(snapshot,"rentals",locale):getCategories("rentals",locale)),"rentals");
  const featured=snapshot?[...selectOffers(snapshot,"rentals").filter(o=>reviewedPhotos(o).length).slice(0,4),...selectOffers(snapshot,"sales").filter(o=>reviewedPhotos(o).length).slice(0,4)]:[];
  const featuredMachines=featured.map(o=>offerCardMachine(o,locale));
  const layout=await publishedHero();
  const order=homeSectionOrder(layout?.content);
  const {contacts}=await readSiteSettings()??defaultSiteSettings;
  const blocks={
   rentals: (<section className="section section--rentals"><Container><SectionHeading title={t.labels.rentalsTitle}/>{navigation==="unavailable"?<CatalogUnavailable locale={locale}/>:navigation?<HomeCloudCategories categories={rentals} locale={locale}/>:<CategoryCollection categories={rentals} locale={locale}/>}<div className={styles.categoryAction}><p>{visualCopy[locale].representative}</p><Button href={hrefFor(locale,"/rentals")} variant="secondary">{t.actions.rentals} →</Button></div></Container></section>),
   sales: (<section className="section section--soft section--sales"><Container><SectionHeading title={t.labels.salesTitle}/>{navigation==="unavailable"?<CatalogUnavailable locale={locale}/>:navigation?<HomeCloudCategories categories={sales} locale={locale} className="category-grid--featured"/>:<CategoryCollection categories={sales} locale={locale} className="category-grid--featured"/>}<div className={styles.categoryAction}><p>{visualCopy[locale].representative}</p><Button href={hrefFor(locale,"/sales")}>{t.actions.sales} →</Button></div></Container></section>),
   featured: (<>{navigation&&navigation!=="unavailable"&&<Suspense fallback={null}><HomeCloudFeatured locale={locale}/></Suspense>}{featuredMachines.length>0&&<section className="section"><Container><SectionHeading title={snapshot?legacyLabels[locale].featured:t.home.latest}/><MachineCollection machines={featuredMachines} locale={locale}/></Container></section>}</>),
   services: (<section className="section section--navy"><Container><SectionHeading title={t.home.services}/><div className={styles.services}>{services.map(s=><Link className={styles.service} key={s.id} href={hrefFor(locale,s.href)}><Image src={homeServiceImage(s.id)} alt="" fill sizes="(max-width: 720px) 100vw, 33vw" unoptimized/><div className={styles.serviceCopy}><h3>{s.title}</h3><p>{s.description}</p><span>{t.actions.learnMore} →</span></div></Link>)}</div><p className={styles.serviceNote}>{visualCopy[locale].representative}</p></Container></section>),
   about: (<section className="section section--soft public-why"><Container><SectionHeading title={publicCopy[locale].why} lead={publicCopy[locale].whyLead}/><div className={styles.aboutStory}><div className={styles.aboutPhoto}><HomeAboutPhoto caption={visualCopy[locale].representative}/></div><div className={styles.aboutText}><p className={styles.aboutLead}>{t.home.aboutLead}</p><h3>{t.brand.slogan}</h3><p>{t.home.intro}</p><div className={styles.aboutActions}><Button href={hrefFor(locale,"/about")} variant="secondary">{t.nav.about} →</Button><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact} →</Button></div></div></div></Container></section>)
  };
  return <>{order.map(key=><Fragment key={key}>{blocks[key]}</Fragment>)}<section id="home-contacts" className="section section--soft"><Container><SectionHeading title={t.footer.contacts}/><div className={styles.homeContacts}><ul className={styles.contactDetails}>{([["rentals",contacts.rentalsPhone],["sales",contacts.salesPhone],["service",contacts.servicePhone]] as const).map(([label,phone])=><li key={label}><span>{t.contact[label]}</span><a href={homePhoneHref(phone)}>{phone}</a></li>)}<li><span>{t.contact.email}</span><a href={`mailto:${contacts.officeEmail}`}>{contacts.officeEmail}</a></li></ul><div className={styles.contactActions}><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact} →</Button></div></div></Container></section></>;
}

export function HomePage({locale}:{locale:Locale}) {
  return <main id="main-content" className={styles.home}><HeroSlider locale={locale}/><HomeFinder locale={locale}/><Suspense fallback={<section className="section section--rentals"><Container><CatalogLoading locale={locale}/></Container></section>}><HomePageContent locale={locale}/></Suspense></main>;
}
async function CatalogPageContent({locale,kind,query}:{locale:Locale;kind:CatalogKind;query:Search}) {
  const cloud=await readEnabledCloudCatalog(locale);
  if(cloud==="unavailable")return <CatalogUnavailable locale={locale}/>;
  const snapshot=cloud?null:await readLegacyCatalog(),cats=orderCatalogCategories(cloud?cloudCategories(cloud,kind):snapshot?legacyCategories(snapshot,kind,locale):getCategories(kind,locale));
  const catalogMachines=cloud?cloud.offers.map(o=>o.machine):snapshot?snapshot.offers.filter(o=>o.kind===kind).map(o=>offerMachine(o,locale)):[];
  const index=buildCatalogFacets(cats,catalogMachines,locale,cloud?.filterDefinitions);
  const counts=cloud||snapshot?catalogCategoryCounts(cats,catalogMachines):undefined;
  const categoryCards=cloud?<DeferredCloudCategories categories={cats} candidates={cloudCoverCandidates(cloud,cats)} locale={locale} className="catalog-categories" catalogOnly/>:<CategoryCollection categories={cats} locale={locale} className="catalog-categories" catalogOnly/>;
  const offers=cloud?<CloudCatalogGrid catalog={cloud} kind={kind} locale={locale} categories={cats} query={query}/>:snapshot?<LegacyGrid snapshot={snapshot} kind={kind} locale={locale} categories={cats} query={query}/>:<><CatalogFilters categories={cats} locale={locale}/><CatalogEmptyState locale={locale} filtered={Boolean(param(query,"q").trim()||param(query,"category"))} resetHref={hrefFor(locale,kind==="sales"?"/sales":"/rentals")}/></>;
  return <CatalogLanding locale={locale} kind={kind} categories={cats} query={query} categoryCards={categoryCards} index={index} counts={counts} availabilityFilter={Boolean(cloud)}>{offers}</CatalogLanding>;
}

export function CatalogPage({locale,kind,query={}}:{locale:Locale;kind:CatalogKind;query?:Search}) {
  const t=getDictionary(locale),title=kind==="sales"?t.labels.salesTitle:t.labels.rentalsTitle;
  return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:title}]}/><div className={catalogStyles.hero}><Image src={kind==="sales"?"/images/demo/slides/sales.webp":"/images/demo/slides/rentals.webp"} alt="" fill sizes="(max-width: 700px) 100vw, 1280px" unoptimized loading="eager" className={catalogStyles.heroImage}/><div className={catalogStyles.heroCopy}><SectionHeading level="h1" title={title} lead={kind==="sales"?t.home.salesLead:t.home.rentalsLead}/><Link className={catalogStyles.heroLink} href={hrefFor(locale,kind==="sales"?"/rentals":"/sales")}>{kind==="sales"?t.actions.rentals:t.actions.sales} <span aria-hidden="true">→</span></Link>{kind==="rentals"&&<a className={catalogStyles.heroGuideLink} href="#rental-guide">{rentalGuideCopy[locale].title} <span aria-hidden="true">↓</span></a>}</div></div><Suspense fallback={<CatalogLoading locale={locale}/>}><CatalogPageContent locale={locale} kind={kind} query={query}/></Suspense>{kind==="rentals"&&<RentalGuide locale={locale}/>}</Container></main>;
}
export async function CategoryPage({locale,kind,slug,query={}}:{locale:Locale;kind:CatalogKind;slug:string;query?:Search}) {
  const cloud=await readEnabledCloudCatalog(locale);
  if(cloud==="unavailable")return <CatalogUnavailable locale={locale} standalone/>;
  const snapshot=cloud?null:await readLegacyCatalog(),t=getDictionary(locale),category=cloud?cloudCategories(cloud,kind).find(c=>c.slug===slug):snapshot?legacyCategories(snapshot,kind,locale).find(c=>c.slug===slug):getCategory(kind,slug,locale);if(!category)notFound();const root=kind==="sales"?"/sales":"/rentals";
  return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:kind==="sales"?t.nav.sales:t.nav.rentals,href:hrefFor(locale,root)},{label:category.name}]}/><SectionHeading level="h1" eyebrow={kind==="sales"?t.nav.sales:t.nav.rentals} title={category.name} lead={category.description??undefined}/>{cloud?<CloudCatalogGrid catalog={cloud} kind={kind} locale={locale} categories={[category]} category={slug} query={query}/>:snapshot?<><LegacyGrid snapshot={snapshot} kind={kind} locale={locale} categories={[category]} category={slug} query={query}/></>:<>{getMachines(kind,category.id).length>0?<><CatalogFilters categories={[category]} locale={locale}/><MachineCollection machines={getMachines(kind,category.id)} locale={locale} catalogOnly/></>:<CatalogEmptyState locale={locale} filtered={Boolean(param(query,"q").trim())} resetHref={hrefFor(locale,`${root}/category/${slug}`)}/>}</>}</Container></main>;
}
export async function MachinePage({locale,kind,id,specification=false}:{locale:Locale;kind:CatalogKind;id:string;specification?:boolean}) {
  const cloud=await readEnabledCloudCatalog(locale);
  if(cloud==="unavailable")return <CatalogUnavailable locale={locale} standalone/>;
  const snapshot=cloud?null:await readLegacyCatalog(),cloudOffer=cloud?findCloudOffer(cloud,kind,id):undefined,offer=snapshot?.offers.find(o=>o.kind===kind&&o.id===id),t=getDictionary(locale),machine=cloud?(cloudOffer?{...cloudOffer.machine,images:await readCloudOfferGallery(cloudOffer).catch(()=>[])}:null):snapshot?(offer?offerMachine(offer,locale):null):getMachine(kind,id),root=kind==="sales"?"/sales":"/rentals";
  if((snapshot||cloud)&&!machine)notFound();
  if(!machine)return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:kind==="sales"?t.nav.sales:t.nav.rentals,href:hrefFor(locale,root)},{label:specification?t.labels.specs:publicCopy[locale].noOffers}]}/><SectionHeading level="h1" title={specification?t.labels.specs:publicCopy[locale].noOffers}/><div className="detail-layout"><BrandPlaceholder className="detail-placeholder"/><EmptyState title={publicCopy[locale].noOffers} description={publicCopy[locale].contactOffer}/></div></Container></main>;
  const category=cloud?cloudCategories(cloud,kind).find(c=>c.id===machine.categoryId):snapshot?legacyCategories(snapshot,kind,locale).find(c=>c.id===machine.categoryId):getCategories(kind,locale).find(c=>c.id===machine.categoryId);
  const primaryImages=offer?offerCardMachine(offer,locale).images:machine.images;
  const related=relatedCatalogMachines(machine,cloud?cloud.offers.map(o=>o.machine):snapshot?selectOffers(snapshot,kind,machine.categoryId).filter(o=>o.id!==machine.id).slice(0,3).map(o=>offerCardMachine(o,locale)):getMachines(kind,machine.categoryId));
  return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:kind==="sales"?t.nav.sales:t.nav.rentals,href:hrefFor(locale,root)},...(category?[{label:category.name,href:hrefFor(locale,`${root}/category/${category.slug}`)}]:[]),{label:machine.title}]}/><MachineExperience locale={locale} machine={machine} category={category} code={cloudOffer?.code??offer?.code} primaryImages={primaryImages} related={related} cloud={!!cloud}/></Container></main>;
}
export async function ServicePage({locale,mobile=false}:{locale:Locale;mobile?:boolean}) {
 const content=mobile?null:await publishedPage("service",locale);
 if(!mobile)return <SiteContentPage locale={locale} slug="service" content={content??defaultPages.service[locale]}/>;
 const t=getDictionary(locale),services=servicesFor(locale);return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:t.nav.service}]}/><SectionHeading level="h1" title={mobile?t.pages.mobileService:t.nav.service}/><div className="service-intro"><BrandPlaceholder className="service-visual"/><div><h2>{t.actions.contact}</h2><p>{mobile?t.pages.mobileServiceDescription:t.pages.serviceDescription}</p><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact}</Button></div></div><div className="service-grid">{services.filter(s=>mobile?s.id==="mobile-service":s.id!=="transport").map(s=><ServiceCard key={s.id} {...s} locale={locale}/>)}</div><div className="contact-strip"><h2>{t.actions.contact}</h2><a href={`tel:${contacts.servicePhone.replaceAll(" ","")}`}>{contacts.servicePhone}</a><a href={`tel:${contacts.mobileServicePhone.replaceAll(" ","")}`}>{contacts.mobileServicePhone}</a></div></Container></main>; }

export async function InfoPage({locale,title,description,image}:{locale:Locale;title:string;description:string;image?:"transport"|"projects"}) {
 const content=image?await publishedPage(image,locale):null;
 if(image)return <SiteContentPage locale={locale} slug={image} content={content??defaultPages[image][locale]}/>;
 const t=getDictionary(locale);return <main id="main-content" className="page"><Container><Breadcrumbs locale={locale} items={[{label:title}]}/><SectionHeading level="h1" title={title}/>{image?<div className="service-intro"><BrandPlaceholder className="service-visual"/><div><h2>{title}</h2><p>{description}</p><Button href={hrefFor(locale,"/contacts")}>{t.actions.contact}</Button></div></div>:<div className="public-contact-panel"><p>{publicCopy[locale].legal}</p><a className="button button--primary" href={`mailto:${contacts.officeEmail}`}>{publicCopy[locale].email}</a></div>}</Container></main>; }
export async function AboutPage({locale}:{locale:Locale}) {
 const content=await publishedPage("about",locale);
 return <SiteContentPage locale={locale} slug="about" content={content??defaultPages.about[locale]}/>;
}
export function ContactsPage({locale}:{locale:Locale}) {
 return <ContactDirectory locale={locale}/>;
}
