"use client";

import { useAdminLocale } from "@/lib/admin/admin-locale-context";
import { locales, localeNames } from "@/config/locales";
import languageStyles from "./admin-language.module.css";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { visibleAdminNavigation } from "@/lib/admin/phase07-navigation";
import { WorkReminders } from "./work-reminders";
import { StaffHeartbeat } from "./staff-heartbeat";
import { staffRoleLabel } from "@/lib/admin/staff-display";
import type { StaffRole } from "@/lib/admin/permissions";
import type { AdminPreferences } from "@/lib/admin/preferences-model";
import { logoutAction } from "./actions";
import styles from "./admin.module.css";


export function AdminShellClient({ children, email, roles, isSystemAdmin = false, preferences }: { children: React.ReactNode; email: string; roles: StaffRole[]; isSystemAdmin?: boolean; preferences: AdminPreferences }) {
  const {locale,t,changeLocale,saving,failed}=useAdminLocale();
  const pathname = usePathname() ?? "/admin";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try { setDesktopCollapsed(window.localStorage.getItem("staiger-admin-sidebar") === "collapsed"); }
      catch { /* The navigation remains usable without local storage. */ }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  function toggleDesktop() {
    const next = !desktopCollapsed;
    setDesktopCollapsed(next);
    try { window.localStorage.setItem("staiger-admin-sidebar", next ? "collapsed" : "expanded"); } catch { /* Optional preference. */ }
  }
  const groups = visibleAdminNavigation(roles);
  const active = groups.flatMap((group) => group.items).find((item) => item.href === pathname)
    ?? groups.flatMap((group) => group.items).filter((item) => pathname.startsWith(`${item.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  const title = active?.label ?? (pathname === "/admin" ? "Табло" : "Администрация");

  return <div className={`${styles.adminShell} ${preferences.density==="compact"?styles.adminCompact:""}`}>
    {roles.length > 0 && <StaffHeartbeat />}
    <header className={styles.topHeader}>
      <button className={styles.menuToggle} type="button" aria-expanded={mobileOpen} aria-controls="admin-sidebar" aria-label={mobileOpen ? t("Затвори навигацията") : t("Отвори навигацията")} onClick={() => setMobileOpen((open) => !open)}>
        <span aria-hidden="true">{mobileOpen ? "×" : "☰"}</span>
      </button>
      <Link href="/admin" className={styles.shellBrand} aria-label="STAIGER BG — администрация">
        <Image src="/images/brand/logo-master-white.svg" alt="STAIGER BG" width={148} height={46} priority />
        <span>{t("АДМИНИСТРАЦИЯ")}</span>
      </Link>
      <div className={styles.userTools}>
        <div className={languageStyles.switcher} role="group" aria-label={t("Език на интерфейса")}>
          {locales.map(code=><button key={code} type="button" onClick={()=>void changeLocale(code)}
            lang={code} aria-label={localeNames[code]} aria-pressed={locale===code}
            disabled={saving||locale===code} className={locale===code?languageStyles.active:undefined}>
            {code.toUpperCase()}
          </button>)}
        </div>
        {failed&&<span role="alert">{t("Опитайте отново.")}</span>}
        {roles.length > 0 && <WorkReminders showCount={preferences.reminders} />}
        <div className={styles.userIdentity}>
          <strong>{roles.length ? <Link className={styles.staffProfileLink} href="/admin/profile">{email || t("Моят профил")}</Link> : email || t("Активиране на профил")}</strong>
          <span>{isSystemAdmin ? t("Главен администратор") : roles.length ? roles.map(role=>t(staffRoleLabel(role))).join(" · ") : t("Защитен служебен достъп")}</span>
        </div>
        <form action={logoutAction}><button className={styles.headerButton} type="submit">{t("Изход")}</button></form>
      </div>
    </header>
    <div className={styles.shellBody}>
      {groups.length > 0 && <>
        {mobileOpen && <button className={styles.mobileScrim} aria-label={t("Затвори навигацията")} onClick={() => setMobileOpen(false)} />}
        <aside id="admin-sidebar" className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ""} ${desktopCollapsed ? styles.sidebarCollapsed : ""}`} aria-label={t("Административна навигация")}>
          <button type="button" className={styles.sidebarCollapse} aria-expanded={!desktopCollapsed} onClick={toggleDesktop}>{desktopCollapsed ? t("Разгъни менюто") : t("Свий менюто")}</button>
          <nav>
            {groups.map((group) => <details className={styles.navGroup} key={group.label} open={group.items.some((item) => item.href === pathname || pathname.startsWith(`${item.href}/`))}>
              <summary><span className={styles.navGroupLabel}>{t(group.label)}</span><span className={styles.navGroupGlyph} aria-hidden="true">{t(group.label).slice(0, 1)}</span></summary>
              <ul>{group.items.map((item) => {
                const isActive = item.href === pathname || (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));
                return <li key={item.href}><Link href={item.href} title={t(item.label)} aria-current={isActive ? "page" : undefined} className={isActive ? styles.navActive : undefined} onClick={() => setMobileOpen(false)}><span className={styles.navItemLabel}>{t(item.label)}</span><span className={styles.navItemGlyph} aria-hidden="true">{t(item.label).slice(0, 1)}</span></Link></li>;
              })}</ul>
            </details>)}
          </nav>
        </aside>
      </>}
      <main className={styles.workspace} id="admin-main">
        {groups.length > 0 && <div className={styles.breadcrumbs} aria-label={t("Навигационен път")}><span>{t("Администрация")}</span><span aria-hidden="true">/</span><strong>{t(title)}</strong></div>}
        {children}
        <footer className={styles.footer}>{t("STAIGER BG · защитена администрация")}</footer>
      </main>
    </div>
  </div>;
}
