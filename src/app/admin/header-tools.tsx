"use client";
import {useRef} from "react";
import Link from "next/link";
import {locales,isLocale} from "@/config/locales";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import {staffRoleLabel} from "@/lib/admin/staff-display";
import type {StaffRole} from "@/lib/admin/permissions";
import {WorkReminders} from "./work-reminders";
import {logoutAction} from "./actions";
import styles from "./header-tools.module.css";

const labels={
 bg:{catalog:"Виж каталога",profile:"Профил",myProfile:"Моят профил",security:"Сигурност",logout:"Изход"},
 en:{catalog:"View catalog",profile:"Profile",myProfile:"My profile",security:"Security",logout:"Log out"},
 el:{catalog:"Κατάλογος",profile:"Προφίλ",myProfile:"Το προφίλ μου",security:"Ασφάλεια",logout:"Έξοδος"},
 sr:{catalog:"Pogledaj katalog",profile:"Profil",myProfile:"Moj profil",security:"Bezbednost",logout:"Odjava"}
};
export function HeaderTools({email,roles,isSystemAdmin,photoOnly=false,reminders}:{email:string;roles:StaffRole[];isSystemAdmin:boolean;photoOnly?:boolean;reminders:boolean}){
 const {locale,t,changeLocale,saving,failed}=useAdminLocale();
 const menu=useRef<HTMLDetailsElement>(null);
 const l=labels[locale];
 const role=isSystemAdmin?t("Главен администратор"):roles.map(r=>t(staffRoleLabel(r))).join(" · ");
 const catalog=<a href={`/${locale}/rentals`} target="_blank" rel="noopener noreferrer">{l.catalog} <span aria-hidden="true">↗</span></a>;
 const language=(className:string)=><label className={className}>
  <span className={styles.sr}>{t("Език на интерфейса")}</span>
  <select value={locale} disabled={saving} onChange={e=>{if(isLocale(e.target.value))void changeLocale(e.target.value);}}>
   {locales.map(code=><option key={code} value={code}>{code.toUpperCase()}</option>)}
  </select>
 </label>;
 return <div className={styles.tools}>
  {language(styles.desktopLanguage)}
  {failed&&<span role="alert">{t("Опитайте отново.")}</span>}
  {roles.length>0&&!photoOnly&&<div className={styles.notifications}><WorkReminders showCount={reminders}/></div>}
  <div className={styles.catalog}>{catalog}</div>
  <details ref={menu} className={styles.profile}>
   <summary><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg><span>{l.profile}</span><span aria-hidden="true">▾</span></summary>
   <div className={styles.menu} onClick={e=>{if((e.target as HTMLElement).closest("a")&&menu.current)menu.current.open=false;}}>
    <div className={styles.identity}><strong>{email||l.myProfile}</strong><small>{role}</small></div>
    {roles.length>0&&<><Link href="/admin/profile">{l.myProfile}</Link><Link href="/admin/mfa">{l.security}</Link></>}
    <div className={styles.mobileCatalog}>{catalog}</div>
    {language(styles.mobileLanguage)}
    <form className={styles.mobileLogout} action={logoutAction}><button type="submit">{l.logout}</button></form>
   </div>
  </details>
  <form className={styles.logout} action={logoutAction}><button type="submit">{l.logout}</button></form>
 </div>;
}
