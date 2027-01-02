"use client";
import requestStyles from "@/components/requests/request-section.module.css";
import Image from "next/image";
import {ServiceDisclosure} from "@/components/requests/service-disclosure";
import Link from "next/link";
import type {Locale} from "@/config/locales";
import {getDictionary} from "@/lib/i18n";
import {hrefFor} from "@/lib/routes";
import {contacts} from "@/services/company";
import type {MobileEnquiryLabels} from "@/services/mobile-service-enquiry";
import styles from "./mobile-service-experience.module.css";

const copy={
 bg:{eyebrow:"Сервиз на място",headline:"Техническа подкрепа на вашия обект",intro:"Когато техниката е на терен, свържете се с мобилния сервиз. Уточняваме нужната намеса и условията за посещение.",call:"Обади се на мобилния сервиз",request:"Изпрати запитване",photo:"Илюстративно изображение",stepsTitle:"Как организираме посещението",steps:["Изпращате данни за машината и обекта","Уточняваме проблема и достъпа","Съгласуваме възможностите и часа"],formTitle:"Данни за посещението",formLead:"Изпратете данни за машината и обекта до сервизния екип.",labels:{equipment:"Модел и сериен номер",location:"Адрес на обекта",issue:"Описание на проблема",timing:"Предпочитана дата"},send:"Отвори имейла",note:"Ще се отвори пощенският ви клиент. Изпращането се потвърждава там.",back:"Към сервиза"},
 en:{eyebrow:"On-site service",headline:"Technical support at your site",intro:"When equipment is on site, contact the mobile service team to discuss the work and visit arrangements.",call:"Call mobile service",request:"Send an enquiry",photo:"Illustrative image",stepsTitle:"Arranging a visit",steps:["Share equipment and site details","Discuss the issue and access","Agree on options and timing"],formTitle:"Visit details",formLead:"Send equipment and site details to the service team.",labels:{equipment:"Model and serial number",location:"Site address",issue:"Description of the issue",timing:"Preferred date"},send:"Open email",note:"Your email client will open. Confirm sending there.",back:"Back to service"},
 el:{eyebrow:"Σέρβις στον χώρο",headline:"Τεχνική υποστήριξη στον χώρο σας",intro:"Επικοινωνήστε με το κινητό σέρβις για τον εξοπλισμό και τις συνθήκες επίσκεψης.",call:"Καλέστε το κινητό σέρβις",request:"Στείλτε αίτημα",photo:"Ενδεικτική εικόνα",stepsTitle:"Οργάνωση επίσκεψης",steps:["Στείλτε στοιχεία εξοπλισμού και χώρου","Συζητήστε το πρόβλημα και την πρόσβαση","Συμφωνήστε τις επιλογές και τον χρόνο"],formTitle:"Στοιχεία επίσκεψης",formLead:"Στείλτε στοιχεία εξοπλισμού και χώρου.",labels:{equipment:"Μοντέλο και σειριακός αριθμός",location:"Διεύθυνση χώρου",issue:"Περιγραφή προβλήματος",timing:"Επιθυμητή ημερομηνία"},send:"Άνοιγμα email",note:"Θα ανοίξει η εφαρμογή email. Επιβεβαιώστε την αποστολή εκεί.",back:"Προς το σέρβις"},
 sr:{eyebrow:"Servis na terenu",headline:"Tehnička podrška na vašoj lokaciji",intro:"Kontaktirajte mobilni servis radi dogovora o radu i uslovima posete.",call:"Pozovite mobilni servis",request:"Pošaljite upit",photo:"Ilustrativna slika",stepsTitle:"Organizacija posete",steps:["Pošaljite podatke o opremi i lokaciji","Opišite problem i pristup","Dogovorite mogućnosti i termin"],formTitle:"Podaci za posetu",formLead:"Pošaljite podatke o mašini i lokaciji servisnom timu.",labels:{equipment:"Model i serijski broj",location:"Adresa lokacije",issue:"Opis problema",timing:"Željeni datum"},send:"Otvori email",note:"Otvara se vaš email program. Tamo potvrdite slanje.",back:"Nazad na servis"}
} satisfies Record<Locale,{eyebrow:string;headline:string;intro:string;call:string;request:string;photo:string;stepsTitle:string;steps:string[];formTitle:string;formLead:string;labels:MobileEnquiryLabels;send:string;note:string;back:string}>;

export function MobileServiceExperience({locale}:{locale:Locale}){
 const c=copy[locale], t=getDictionary(locale);
 const phone="tel:"+contacts.mobileServicePhone.replaceAll(" ","");
 return <main id="main-content" className="page"><div className="container">
  <nav className="breadcrumbs" aria-label={t.labels.breadcrumbs}><ol><li><Link href={hrefFor(locale,"")}>{t.nav.home}</Link></li><li><Link href={hrefFor(locale,"/service")}>{t.nav.service}</Link></li><li aria-current="page">{t.pages.mobileService}</li></ol></nav>
  <div className={styles.layout}>
   <header className={styles.hero}>
    <div className={styles.heroCopy}><p className={styles.kicker}>STAIGER BG / {c.eyebrow}</p><h1>{t.pages.mobileService}</h1><h2>{c.headline}</h2><p>{c.intro}</p>
     <div className={styles.actions}><a className="button button--primary" href={phone}>{c.call}</a><Link className={styles.requestLink} href="#mobile-form">{c.request} →</Link></div>
    </div>
    <div className={styles.photo}><Image src="/images/service-editorial/mobile-service-site.webp" alt="" fill sizes="(max-width: 850px) 100vw, 55vw" className={styles.image}/>
     <Image src="/images/brand/logo-master.svg" alt="" width={640} height={150} unoptimized className={styles.vanLogo}/>
     <span className={styles.caption}>{c.photo}</span>
    </div>
   </header>
   <section className={styles.steps}><p className={styles.kicker}>STAIGER BG / 01</p><h2>{c.stepsTitle}</h2>
    <ol>{c.steps.map((step,i)=><li key={step}><span aria-hidden="true">{String(i+1).padStart(2,"0")}</span>{step}</li>)}</ol>
   </section>
   <section className={requestStyles.section} id="mobile-request"><div><p className={styles.kicker}>STAIGER BG / 02</p><h2>{c.formTitle}</h2><p>{c.formLead}</p><a className={requestStyles.phone} href={phone}>{c.call} · {contacts.mobileServicePhone}</a></div>
    <ServiceDisclosure locale={locale} mode="mobile" label={c.request} id="mobile-form"/>
   </section>
   <Link className="text-link" href={hrefFor(locale,"/service")}>← {c.back}</Link>
  </div>
 </div></main>;
}
