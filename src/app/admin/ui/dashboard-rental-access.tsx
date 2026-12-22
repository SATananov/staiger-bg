"use client";
import Link from "next/link";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import styles from "./dashboard-rental-access.module.css";

const copy = {
 bg: {title:"Наеми и наличност", description:"Проверете свободните машини, резервациите и сервизните периоди.", calendar:"Наличност и календар", offers:"Оферти за наем"},
 en: {title:"Rentals and availability", description:"Check available machines, reservations and service periods.", calendar:"Availability and calendar", offers:"Rental listings"},
 el: {title:"Μισθώσεις και διαθεσιμότητα", description:"Ελέγξτε διαθέσιμα μηχανήματα, κρατήσεις και περιόδους συντήρησης.", calendar:"Διαθεσιμότητα και ημερολόγιο", offers:"Προσφορές μίσθωσης"},
 sr: {title:"Najam i dostupnost", description:"Proverite dostupne mašine, rezervacije i periode servisa.", calendar:"Dostupnost i kalendar", offers:"Ponude za najam"}
};

export function DashboardRentalAccess() {
 const {locale}=useAdminLocale();
 const c=copy[locale];
 return <section className={styles.section} aria-labelledby="dashboard-rental-title">
  <div className={styles.intro}>
   <span className={styles.icon} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
     <rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h3m3 0h3m-9 3h3"/>
    </svg>
   </span>
   <div><h2 id="dashboard-rental-title">{c.title}</h2><p>{c.description}</p></div>
  </div>
  <div className={styles.actions}>
   <Link prefetch={false} className={styles.primary} href="/admin/workspace/availability">{c.calendar}<span aria-hidden="true">→</span></Link>
   <Link prefetch={false} className={styles.secondary} href="/admin/workspace/rentals">{c.offers}</Link>
  </div>
 </section>;
}
