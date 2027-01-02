import type {ReactNode} from "react";
import type {Locale} from "@/config/locales";
import styles from "./catalogue-disclosure.module.css";
const labels={bg:["Предложения от каталога","Разгъни предложенията"],en:["Equipment from the catalogue","Expand offers"],el:["Εξοπλισμός καταλόγου","Εμφάνιση προσφορών"],sr:["Ponude iz kataloga","Prikaži ponude"]};
export function CatalogueDisclosure({locale,children}:{locale:Locale;children:ReactNode}){
 return <section className="section"><div className="container"><details className={styles.details}>
  <summary><h2 className="section-heading"><span className="section-heading__marker" aria-hidden="true"/>{labels[locale][0]}</h2><span className={styles.arrow} aria-hidden="true">⌄</span><span className={styles.sr}>{labels[locale][1]}</span></summary>
  <div className={styles.content}>{children}</div>
 </details></div></section>;
}
