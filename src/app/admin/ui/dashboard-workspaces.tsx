"use client";
import Link from "next/link";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import {dashboardWorkspaces,type DashboardWorkspace} from "@/lib/admin/dashboard-workspaces";
import type {StaffRole} from "@/lib/admin/permissions";
import styles from "./dashboard-workspaces.module.css";

const copy={
 bg:{title:"Работни области",lead:"Бърз достъп до ежедневните задачи.",labels:["Всички машини","Продажба","Под наем","Клиенти","Медийно студио","Страници"],descriptions:["Машинни досиета и свързани оферти.","Оферти за продажба и статуси.","Наеми и наличност.","Клиентски досиета и контакти.","Подготовка на изображения.","Съдържание на публичния сайт."]},
 en:{title:"Workspaces",lead:"Quick access to everyday tasks.",labels:["All machines","Sales","Rentals","Customers","Media studio","Pages"],descriptions:["Machine records and linked listings.","Sales listings and statuses.","Rentals and availability.","Customer records and contacts.","Prepare images.","Public website content."]},
 el:{title:"Χώροι εργασίας",lead:"Γρήγορη πρόσβαση στις καθημερινές εργασίες.",labels:["Όλα τα μηχανήματα","Πωλήσεις","Μισθώσεις","Πελάτες","Στούντιο πολυμέσων","Σελίδες"],descriptions:["Φάκελοι και συνδεδεμένες προσφορές.","Προσφορές πώλησης.","Μισθώσεις και διαθεσιμότητα.","Στοιχεία πελατών.","Προετοιμασία εικόνων.","Περιεχόμενο δημόσιου ιστοτόπου."]},
 sr:{title:"Radni prostori",lead:"Brz pristup svakodnevnim zadacima.",labels:["Sve mašine","Prodaja","Najam","Klijenti","Medijski studio","Stranice"],descriptions:["Dosijei i povezane ponude.","Prodajne ponude.","Najam i dostupnost.","Dosijei i kontakti klijenata.","Priprema slika.","Sadržaj javnog sajta."]}
};
const order:DashboardWorkspace[]=["/admin/workspace/machines","/admin/workspace/sales","/admin/workspace/rentals","/admin/workspace/customers","/admin/workspace/media-studio","/admin/workspace/pages"];
const paths=[
 "M3 17h18M5 17v-6h10l4 4v2M8 11V6h6v5M7 19h2m7 0h2",
 "M4 8h16v12H4zM8 8V5h8v3M4 12h16",
 "M4 7h16v13H4zM8 4v6m8-6v6M4 12h16",
 "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8-1a2.5 2.5 0 1 0 0-5M3 20v-2a5 5 0 0 1 10 0v2m2-7a5 5 0 0 1 6 5v2",
 "M3 5h18v14H3zM4 16l5-5 4 4 3-3 5 5M16 9h1",
 "M5 3h10l4 4v14H5zM14 3v5h5M8 12h8m-8 4h8"
];
export function DashboardWorkspaces({roles}:{roles:StaffRole[]}){
 const {locale}=useAdminLocale();
 const c=copy[locale], links=dashboardWorkspaces(roles);
 if(!links.length)return null;
 return <section className={styles.section} aria-labelledby="dashboard-workspaces-title">
  <div className={styles.heading}><h2 id="dashboard-workspaces-title">{c.title}</h2><p>{c.lead}</p></div>
  <div className={styles.grid}>{links.map(href=>{
   const i=order.indexOf(href);
   return <Link prefetch={false} key={href} href={href} className={styles.card}>
    <span className={styles.icon} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[i]}/></svg></span>
    <strong>{c.labels[i]}</strong><span className={styles.description}>{c.descriptions[i]}</span><span className={styles.arrow} aria-hidden="true">→</span>
   </Link>;
  })}</div>
 </section>;
}
