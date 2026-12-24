import type {Locale} from "@/config/locales";
import {getDictionary} from "@/lib/i18n";
import {contacts} from "@/services/company";
import {Breadcrumbs,Container} from "@/components/shared/ui";
import {ContactIcon,type ContactIconName} from "./contact-icon";
import styles from "./contact-directory.module.css";

const copy={
 bg:{lead:"Изберете отдел и се свържете директно с екипа ни по телефон или имейл.",phones:"Телефони",emails:"Имейли",mobile:"Мобилен сервиз"},
 en:{lead:"Choose a department to call or email our team directly.",phones:"Phone numbers",emails:"Email addresses",mobile:"Mobile service"},
 el:{lead:"Επιλέξτε τμήμα για απευθείας τηλεφωνική ή ηλεκτρονική επικοινωνία.",phones:"Τηλέφωνα",emails:"Email",mobile:"Κινητό σέρβις"},
 sr:{lead:"Izaberite odeljenje i kontaktirajte naš tim telefonom ili e-poštom.",phones:"Telefoni",emails:"E-pošta",mobile:"Mobilni servis"}
} as const;
const telephone=(value:string)=>"tel:"+value.replace(/\s/g,"");
export function ContactDirectory({locale}:{locale:Locale}) {
 const t=getDictionary(locale),c=copy[locale];
 const phones:{label:string;icon:ContactIconName;values:{number:string;label?:string}[]}[]=[
  {label:t.contact.rentals,icon:"phone",values:[{number:contacts.rentalsPhone}]},
  {label:t.contact.sales,icon:"phone",values:[{number:contacts.salesPhone}]},
  {label:t.contact.service,icon:"service",values:[{number:contacts.servicePhone},{number:contacts.mobileServicePhone,label:c.mobile}]}
 ];
 const emails:{label:string;city:string;email:string;icon:ContactIconName}[]=[
  {label:t.contact.office,city:t.contact.sofia,email:contacts.officeEmail,icon:"office"},
  {label:t.contact.serviceEmail,city:t.contact.kardzhali,email:contacts.serviceEmail,icon:"mail"}
 ];
 return <main id="main-content" className="page"><Container>
  <Breadcrumbs locale={locale} items={[{label:t.nav.contacts}]}/>
  <header className={styles.intro}><p className={styles.kicker}>STAIGER BG</p>
   <h1>{t.nav.contacts}</h1><p className={styles.lead}>{c.lead}</p>
  </header>
  <section aria-label={c.phones} className={styles.grid}>
   {phones.map(item=><article className={styles.card} key={item.label}>
    <span className={styles.icon}><ContactIcon name={item.icon}/></span>
    <h2>{item.label}</h2>
    {item.values.map(value=><div key={value.number}>
     {value.label&&<p>{value.label}</p>}
     <a href={telephone(value.number)}>{value.number}</a>
    </div>)}
   </article>)}
  </section>
  <section aria-label={c.emails} className={styles.grid+" "+styles.emails}>
   {emails.map(item=><article className={styles.card} key={item.email}>
    <span className={styles.icon}><ContactIcon name={item.icon}/></span>
    <h2>{item.label}</h2><p>{item.city}</p>
    <a href={"mailto:"+item.email}>{item.email}</a>
   </article>)}
  </section>
 </Container></main>;
}
