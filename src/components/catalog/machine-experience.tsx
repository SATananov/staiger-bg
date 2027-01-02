import requestStyles from "@/components/requests/request-section.module.css";
import {RequestDisclosure} from "@/components/requests/request-disclosure";
import {RentalRequestForm} from "@/components/requests/rental-request-form";
import {SalesEnquiryForm} from "@/components/requests/sales-enquiry-form";
import {MachineCalendarBadge} from "@/components/catalog/machine-calendar-badge";
import {EquipmentSelectionActions} from "@/components/equipment/equipment-selection";
import {equipmentItem} from "@/services/equipment-selection";
import Link from "next/link";
import type {Locale} from "@/config/locales";
import type {EquipmentCategory,Machine,MachineImage} from "@/types/equipment";
import {getDictionary} from "@/lib/i18n";
import {hrefFor} from "@/lib/routes";
import {contacts} from "@/services/company";
import {highlightMachineSpecifications,machineEnquiryHref,machineExperienceCopy,publicMachineDocuments,publicMachineImages} from "@/services/industrial-machine";
import {BrandPlaceholder,VisualMedia} from "@/components/shared/visuals";
import {SectionHeading,SpecificationTable} from "@/components/shared/ui";
import {MachineCollection} from "@/components/catalog/public-catalog-collections";
import {DeferredCloudMachines} from "@/components/catalog/deferred-cloud-collection";
import styles from "./machine-experience.module.css";
import {rentalCopy} from "../requests/rental-request-copy";
import {listingUuid} from "@/lib/rental-requests/model";

export function MachineExperience({locale,machine,category,code,primaryImages,related,cloud}:{
  locale:Locale;machine:Machine;category?:EquipmentCategory;code?:string;primaryImages:MachineImage[];related:Machine[];cloud:boolean
}) {
  const t=getDictionary(locale),c=machineExperienceCopy[locale];
  const images=publicMachineImages(machine,primaryImages),highlights=highlightMachineSpecifications(machine.specifications),documents=publicMachineDocuments(machine.documents);
  const root=machine.kind==="sales"?"/sales":"/rentals";
  const phone=machine.kind==="sales"?contacts.salesPhone:contacts.rentalsPhone;
  const rentalForm=cloud&&machine.kind==="rentals"&&listingUuid.test(machine.id);
  const salesForm=cloud&&machine.kind==="sales"&&listingUuid.test(machine.id);
  const enquiry=machineEnquiryHref(locale,machine,code,contacts.officeEmail);
  return <div className={styles.experience}>
    <div className={styles.heading}>
      <SectionHeading level="h1" eyebrow={t.nav[machine.kind]} title={machine.title}/>
      {code&&<p className={styles.reference}>{c.reference}: <strong>{code}</strong></p>}
    </div>
    <div className={styles.hero}>
      <div className={styles.galleryPanel}>
        <MachineCalendarBadge locale={locale} event={machine.calendar} fallback legend/>
        <div style={{position:"relative"}}>
          {images.length?<VisualMedia key={machine.kind+"-"+machine.id} images={images} locale={locale} watermark="auto" className="machine-gallery" sizes="(max-width: 800px) 100vw, 58vw"/>:<BrandPlaceholder className="detail-placeholder"/>}
        </div>
        {images.length>0&&<p className={styles.galleryHint}>{c.galleryHint}</p>}
      </div>
      <div className={styles.information}>
        {highlights.length>0&&<section aria-label={c.overview} className={styles.highlights}>
          <h2>{c.overview}</h2>
          <dl>{highlights.map((spec,i)=><div key={spec.key+":"+i}><dt>{spec.label}</dt><dd>{spec.value}{spec.unit&&<span> {spec.unit}</span>}</dd></div>)}</dl>
          <a className={styles.specLink} href="#machine-specifications">{t.labels.specs} <span aria-hidden="true">↓</span></a>
        </section>}
        <EquipmentSelectionActions item={equipmentItem(machine,images)} locale={locale}/>

      </div>
    </div>
    <section className={requestStyles.section} id="machine-request">
      <div><h2>{c.enquiry}</h2><p><MachineCalendarBadge locale={locale} event={machine.calendar} fallback/></p>
       {machine.calendar?.status==="rented"||machine.calendar?.status==="reserved"||machine.calendar?.status==="repair"
        ?<p>{{bg:"Попитайте ни за следваща възможна дата.",en:"Ask us for the next available date.",el:"Ρωτήστε μας για την επόμενη διαθέσιμη ημερομηνία.",sr:"Pitajte nas za sledeći slobodan termin."}[locale]}</p>
        :!machine.calendar&&<p>{t.labels.availabilityUnconfirmed}</p>}
       <a className={requestStyles.phone} href={"tel:"+phone.replaceAll(" ","")}>{c.call}: {phone}</a>
      </div>
      <div>
       {rentalForm?<RequestDisclosure locale={locale} label={rentalCopy[locale].button}><RentalRequestForm locale={locale} listingId={machine.id}/></RequestDisclosure>
        :salesForm?<RequestDisclosure locale={locale}><SalesEnquiryForm locale={locale} listing={machine.id}/></RequestDisclosure>
        :<a className="button button--primary" href={enquiry}>{c.email} →</a>}
       <p>{rentalForm?rentalCopy[locale].hint:salesForm?({bg:"Запитването се записва в администрацията.",en:"Your enquiry is recorded in our administration system.",el:"Το αίτημα καταγράφεται στη διαχείριση.",sr:"Upit se beleži u administraciji."} as const)[locale]:c.mailHint}</p>
       <Link className="text-link" href={hrefFor(locale,"/contacts")}>{t.nav.contacts} →</Link>
      </div>
    </section>
    <div className={styles.details}>
      <section id="machine-specifications" className={styles.specs}>
        <h2>{t.labels.specs}</h2>
        <SpecificationTable specifications={machine.specifications} locale={locale}/>
      </section>
      <div className={styles.detailsAside}>
        {machine.description?.trim()&&<section className={styles.description}><h2>{c.description}</h2><p>{machine.description}</p></section>}
        <section className={styles.documents}><h2>{c.documents}</h2>
          {documents.length>0?<ul className="machine-documents">{documents.map(doc=><li key={doc.href}><a href={doc.href}>{doc.title} <span aria-hidden="true">↗</span></a></li>)}</ul>:<><p>{c.documentsRequest}</p>{salesForm?<Link className={styles.specLink} href={hrefFor(locale,"/enquiry")+"?listing="+machine.id}>{c.email} →</Link>:<a className={styles.specLink} href={enquiry}>{c.email} <span aria-hidden="true">→</span></a>}</>}
        </section>
      </div>
    </div>
    {related.length>0&&<section className={styles.related}>
      <div className={styles.relatedHeader}><SectionHeading title={c.related}/>{category&&<Link className={styles.specLink} href={hrefFor(locale,root+"/category/"+category.slug)}>{c.all} <span aria-hidden="true">→</span></Link>}</div>
      {cloud?<DeferredCloudMachines machines={related} locale={locale} className="catalog-categories"/>:<MachineCollection machines={related} locale={locale} className="catalog-categories"/>}
    </section>}
  </div>;
}
