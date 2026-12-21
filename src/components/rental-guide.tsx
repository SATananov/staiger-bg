import {RentalDocumentLibrary} from "./rental-document-library";
import Link from "next/link";
import type {Locale} from "@/config/locales";
import {hrefFor} from "@/lib/routes";
import {rentalGuideCopy,sampleKinds,type SampleKind} from "./rental-guide-copy";
import styles from "./rental-guide.module.css";
import {sampleDetails} from "./rental-sample-details";
export function RentalGuide({locale}:{locale:Locale}){
 const c=rentalGuideCopy[locale];
 return <section className={styles.guide} id="rental-guide" aria-labelledby="rental-guide-title">
  <header><h2 id="rental-guide-title">{c.title}</h2><p>{c.lead}</p></header>
  <ol className={styles.steps}>{c.steps.map((step,i)=><li key={step}><span aria-hidden="true">{i+1}</span><p>{step}</p></li>)}</ol>
  <RentalDocumentLibrary locale={locale}/>
 </section>;
}
export function RentalSample({locale,kind,printControl}:{locale:Locale;kind:SampleKind;printControl:React.ReactNode}){
 const c=rentalGuideCopy[locale],i=sampleKinds.indexOf(kind);
 return <div className={styles.samplePage}>
  <div className={styles.controls}><Link href={hrefFor(locale,"/rentals")+"#rental-guide"} prefetch={false}>← {c.back}</Link>{printControl}</div>
  <article className={styles.sheet}>
   <p className={styles.stamp}>{c.sample}</p><h1>{c.documents[i][0]}</h1>
   <p>{c.documents[i][1]}</p>
   <dl>{[...c.fields.map((label,j)=>[label,c.values[j]]),...sampleDetails[locale][kind]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
   <p className={styles.notice}>{c.notice}</p>
  </article>
 </div>;
}

