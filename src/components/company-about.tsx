import Link from "next/link";
import type {Locale} from "@/config/locales";
import type {PageText} from "@/lib/site-content/model";
import {getDictionary} from "@/lib/i18n";
import {hrefFor} from "@/lib/routes";
import {AboutCards} from "./about-cards";
import styles from "./showcase-page.module.css";

const explore={bg:"Разгледайте",en:"Explore",el:"Εξερευνήστε",sr:"Istražite"};
export function CompanyAbout({locale,content}:{locale:Locale;content:PageText}) {
 const t=getDictionary(locale);
 return <div className={styles.layout}>
  <header className={styles.hero}><div className={styles.intro}>
   <p className={styles.kicker}>STAIGER BG</p>
   <h1>{content.title}</h1><p className={styles.lead}>{content.lead}</p>
   <div className={styles.actions}>
    <Link className="button button--primary" href={hrefFor(locale,"/rentals")}>{t.actions.rentals} →</Link>
    <Link className="button button--secondary" href={hrefFor(locale,"/sales")}>{t.actions.sales}</Link>
   </div>
  </div></header>
  <nav className={styles.jump} aria-label={explore[locale]}>
   <span>{explore[locale]}</span>
   {content.sections.map((s,i)=><a key={i} href={"#about-section-"+i}>{s.heading} ↓</a>)}
  </nav>
  <AboutCards locale={locale} sections={content.sections}/>
  <div className={styles.footer}><Link className="text-link" href={hrefFor(locale,"/contacts")}>{t.actions.contact} →</Link></div>
 </div>;
}
