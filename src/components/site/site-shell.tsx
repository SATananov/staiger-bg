import {PublicBusinessNavigation} from "./public-business-navigation";
import {HolidayPublic} from "@/components/holiday/holiday-public";
import {EquipmentFavoritesTrigger,EquipmentSelectionDock} from "@/components/equipment/equipment-selection";
import styles from "./industrial-navigation.module.css";
import { BackToTop } from "@/components/shared/back-to-top";
import { StaffSiteReturn } from "@/components/site/staff-site-return";
import { StaffAccessLink } from "@/components/site/staff-access-link";
import Image from "next/image";
import {PublicBranding} from "@/lib/site-branding/public-branding";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { readEnabledCloudNavigation } from "@/services/cloud-catalog/ui-server";
import { readLegacyCatalog, legacyCategories } from "@/services/legacy-catalog/server";
import type { CatalogKind, EquipmentCategory } from "@/types/equipment";
import type { Locale } from "@/config/locales";
import { brand } from "@/config/brand";
import { getDictionary } from "@/lib/i18n";
import { hrefFor } from "@/lib/routes";
import {defaultSiteSettings,type SiteSettings} from "@/lib/site-settings";
import {readSiteSettings} from "@/lib/site-settings-public";
import {readNavigation} from "@/lib/site-navigation/navigation-public";
import {defaultNavigation,resolveEntries,type NavigationContent} from "@/lib/site-navigation/navigation-model";
import { HERO_SECTIONS, type HeroSection } from "@/services/legacy-catalog/hero-model";
import { DesktopNavigation } from "@/components/site/desktop-navigation";
import { LanguageSwitcher,MobileNavigation,MobileShortcutNavigation } from "@/components/site/navigation";
import { Container } from "@/components/shared/ui";
export function BrandWordmark({locale,footer=false,settings=defaultSiteSettings}:{locale:Locale;footer?:boolean;settings?:SiteSettings}) { const t=getDictionary(locale);return <Link className={`brand-wordmark${footer?" brand-wordmark--footer":""}`} href={hrefFor(locale,"")} aria-label={`${brand.name} — ${settings.text[locale].slogan||t.brand.slogan}`}><Image src={"/api/site-branding/logo"} alt={brand.name} width={640} height={150} unoptimized loading={footer?"lazy":"eager"} fetchPriority={footer?"auto":"high"}/><span className="brand-wordmark__descriptor">{settings.text[locale].descriptor||t.brand.descriptor}</span><span className="brand-wordmark__slogan">{settings.text[locale].slogan||t.brand.slogan}</span></Link>; }
export function SiteHeader({locale,categories,settings=defaultSiteSettings,nav=defaultNavigation()}:{locale:Locale;nav?:NavigationContent;settings?:SiteSettings;categories?:Record<CatalogKind,Pick<EquipmentCategory,"id"|"slug"|"name">[]>}) {
  const t=getDictionary(locale);
  return <header className={`site-header ${styles.header}`}>
    {/* STAIGER_SITE_SWITCH */}<StaffSiteReturn locale={locale}/>
    <div className={styles.utility}>
      <Container className={styles.utilityInner}>
        <div className={styles.contactLinks}>
          <a className={styles.secondaryContact} href={`tel:${settings.contacts.rentalsPhone.replaceAll(" ","")}`}><span>{t.nav.rentals}</span><b>{settings.contacts.rentalsPhone}</b></a>
          <a className={styles.primaryPhone} href={`tel:${settings.contacts.salesPhone.replaceAll(" ","")}`}><span>{t.nav.sales}</span><b>{settings.contacts.salesPhone}</b></a>
          <a className={`${styles.secondaryContact} ${styles.contactEmail}`} href={`mailto:${settings.contacts.officeEmail}`}>{settings.contacts.officeEmail}</a>
        </div>
        <HolidayPublic locale={locale} restoreOnly/>
        <Suspense fallback={null}><LanguageSwitcher locale={locale}/></Suspense>
      </Container>
    </div>
    <div className={styles.mainBar}>
      <Container className={styles.mainInner}>
        <BrandWordmark locale={locale} settings={settings}/>
        <Suspense fallback={null}><DesktopNavigation locale={locale} categories={categories} links={resolveEntries(nav.header,locale)}/></Suspense>
        <div className={styles.headerActions}><EquipmentFavoritesTrigger locale={locale}/><Suspense fallback={null}><MobileNavigation locale={locale} categories={categories} links={resolveEntries(nav.header,locale)}/></Suspense></div>
      </Container>
    </div>
  </header>;
}
export function SiteFooter({locale,settings=defaultSiteSettings,nav=defaultNavigation()}:{locale:Locale;settings?:SiteSettings;nav?:NavigationContent}) { const t=getDictionary(locale);return <footer className="site-footer"><Container><div className="footer-main"><div className="footer-brand"><BrandWordmark locale={locale} footer settings={settings}/></div><div><h2>{t.footer.navigation}</h2><ul>{resolveEntries(nav.footer,locale).map(item=><li key={item.key}><Link href={item.href}>{item.label}</Link></li>)}</ul></div><div><h2>{t.footer.contacts}</h2><ul><li><a href={`tel:${settings.contacts.rentalsPhone.replaceAll(" ","")}`}>{t.contact.rentals}: {settings.contacts.rentalsPhone}</a></li><li><a href={`tel:${settings.contacts.salesPhone.replaceAll(" ","")}`}>{t.contact.sales}: {settings.contacts.salesPhone}</a></li><li><a href={`tel:${settings.contacts.servicePhone.replaceAll(" ","")}`}>{t.contact.service}: {settings.contacts.servicePhone}</a></li><li><a href={`tel:${settings.contacts.mobileServicePhone.replaceAll(" ","")}`}>{t.contact.mobileService}: {settings.contacts.mobileServicePhone}</a></li><li><a href={`mailto:${settings.contacts.officeEmail}`}>{settings.contacts.officeEmail}</a></li><li><a href={`mailto:${settings.contacts.serviceEmail}`}>{settings.contacts.serviceEmail}</a></li><li>{settings.text[locale].locations}</li></ul>{settings.text[locale].footerNote&&<p>{settings.text[locale].footerNote}</p>}</div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {brand.name} — {t.footer.rights}</span><div className="footer-bottom__links"><HolidayPublic locale={locale}/><Link href={hrefFor(locale,"/legal/privacy")}>{t.footer.privacy}</Link><Link href={hrefFor(locale,"/legal/terms")}>{t.footer.terms}</Link><StaffAccessLink locale={locale} label={t.footer.staffAccess}/> </div></div></Container></footer>; }
const businessNavigationTitle={
  bg:"Открийте нашите решения",
  en:"Explore our solutions",
  el:"Ανακαλύψτε τις λύσεις μας",
  sr:"Otkrijte naša rešenja"
} as const;
const businessIconPaths:Record<HeroSection,string>={
  rentals:"M5 5h14a2 2 0 0 1 2 2v13H3V7a2 2 0 0 1 2-2Z M7 3v4 M17 3v4 M3 10h18 M8 15h3 M14 15h2",
  sales:"M3 4h3l3 11h10l2-8H7 M10 20h.01 M18 20h.01 M10 20a1 1 0 1 0 0 .01 M18 20a1 1 0 1 0 0 .01",
  service:"M14.7 6.3a5 5 0 0 0-6.4 6.4L3.8 17.2a2.1 2.1 0 0 0 3 3l4.5-4.5a5 5 0 0 0 6.4-6.4l-3.1 3.1-3-3 3.1-3.1Z",
  transport:"M2 5h13v13H2z M15 10h4l3 4v4h-7 M5 18a2 2 0 1 0 4 0 M17 18a2 2 0 1 0 4 0",
  projects:"M3 18h18 M5 17v-2a7 7 0 0 1 5-6.7V6h4v2.3A7 7 0 0 1 19 15v2 M10 8v5 M14 8v5"
};
function BusinessNavigation({locale}:{locale:Locale}){
  const t=getDictionary(locale);
  return <nav className="business-navigation" aria-label={businessNavigationTitle[locale]}>
    <Container>
      <div className="business-navigation__heading"><span aria-hidden="true"/><h2>{businessNavigationTitle[locale]}</h2></div>
      <ul className="business-navigation__grid">
        {HERO_SECTIONS.map(section=><li key={section}><Link href={hrefFor(locale,`/${section}`)} className="business-navigation__link">
          <span className="business-navigation__icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" focusable="false"><path d={businessIconPaths[section]}/></svg></span>
          <span className="business-navigation__label">{t.nav[section]}</span>
          <svg className="business-navigation__arrow" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M4 10h12m-5-5 5 5-5 5"/></svg>
        </Link></li>)}
      </ul>
    </Container>
  </nav>;
}
const catalogueNotice={
 bg:"Наличността и техническите характеристики се потвърждават при запитване. Част от изображенията са представителни.",
 en:"Availability and technical details are confirmed on request. Some images are representative.",
 el:"Η διαθεσιμότητα και τα τεχνικά στοιχεία επιβεβαιώνονται κατόπιν αιτήματος. Ορισμένες εικόνες είναι ενδεικτικές.",
 sr:"Dostupnost i tehnički podaci potvrđuju se na upit. Pojedine slike su reprezentativne."
} as const;
function CatalogueNotice({locale}:{locale:Locale}){return <div className="public-catalogue-notice"><Container><p>{catalogueNotice[locale]}</p></Container></div>;}
export async function SiteFrame({children,locale}:{children:ReactNode;locale:Locale}) { const settings=await readSiteSettings()??defaultSiteSettings;const nav=await readNavigation()??defaultNavigation();const cloud=await readEnabledCloudNavigation(locale),snapshot=cloud?null:await readLegacyCatalog(),t=getDictionary(locale);const pick=(kind:CatalogKind)=>(cloud==="unavailable"?[]:cloud?cloud[kind]:snapshot?legacyCategories(snapshot,kind,locale):[]).map(({id,slug,name})=>({id,slug,name}));const categories=cloud||snapshot?{sales:pick("sales"),rentals:pick("rentals")}:undefined;return <EquipmentSelectionDock key={locale} locale={locale}><a className="skip-link" href="#main-content">{t.labels.skipToContent}</a><SiteHeader locale={locale} categories={categories} settings={settings} nav={nav}/><HolidayPublic locale={locale} bannerOnly/>{children}<PublicBusinessNavigation><BusinessNavigation locale={locale}/></PublicBusinessNavigation><CatalogueNotice locale={locale}/><SiteFooter locale={locale} settings={settings} nav={nav}/><BackToTop locale={locale}/><Suspense fallback={null}><MobileShortcutNavigation locale={locale} links={resolveEntries(nav.quick,locale)}/></Suspense><PublicBranding/></EquipmentSelectionDock>; }
