"use client";
import { HeaderTools } from "./header-tools";

import {activeNavigationPath,shortNavigationLabel} from "@/lib/admin/navigation-location";
import { useAdminLocale } from "@/lib/admin/admin-locale-context";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type CSSProperties } from "react";
import {SidebarResize,readSidebarWidth,defaultSidebarWidth} from "./sidebar-resize/sidebar-resize";
import { type AdminNavGroup } from "@/lib/admin/phase07-navigation";
import { AdminNavigation } from "./navigation/admin-navigation";
import navStyles from "./navigation/navigation.module.css";
import { StaffHeartbeat } from "./staff-heartbeat";
import type { StaffRole } from "@/lib/admin/permissions";
import type { AdminPreferences } from "@/lib/admin/preferences-model";
import styles from "./admin.module.css";


export function AdminShellClient({ children, groups, email, roles, isSystemAdmin = false, photoOnly = false, preferences }: { children: React.ReactNode; groups:readonly AdminNavGroup[]; email: string; roles: StaffRole[]; isSystemAdmin?: boolean; photoOnly?: boolean; preferences: AdminPreferences }) {
  const {t,locale}=useAdminLocale();
  const pathname = usePathname() ?? "/admin";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [sidebarWidth,setSidebarWidth]=useState(defaultSidebarWidth);
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try { setDesktopCollapsed(window.localStorage.getItem("staiger-admin-sidebar") === "collapsed");
        setSidebarWidth(readSidebarWidth()); }
      catch { /* The navigation remains usable without local storage. */ }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  function toggleDesktop() {
    const next = !desktopCollapsed;
    setDesktopCollapsed(next);
    try { window.localStorage.setItem("staiger-admin-sidebar", next ? "collapsed" : "expanded"); } catch { /* Optional preference. */ }
  }

  const allItems=groups.flatMap(g=>g.items);
  const searchItems=groups.flatMap(g=>g.searchItems??[]);
  const activePath=activeNavigationPath(pathname,[...allItems,...searchItems].map(i=>i.href));
  const active=[...allItems,...searchItems].find(i=>i.href===activePath);
  const group = groups.find(g=>[...g.items,...(g.searchItems??[])].some(i=>i.href===active?.href));
  const title = active?.label ?? (pathname === "/admin" ? "Табло" : "Администрация");

  return <div className={`${styles.adminShell} ${preferences.density==="compact"?styles.adminCompact:""}`}>
    {roles.length > 0 && !photoOnly && <StaffHeartbeat />}
    <header data-admin-window-boundary="top" className={styles.topHeader}>
      <button className={styles.menuToggle} type="button" aria-expanded={mobileOpen} aria-controls="admin-sidebar" aria-label={mobileOpen ? t("Затвори навигацията") : t("Отвори навигацията")} onClick={() => setMobileOpen((open) => !open)}>
        <span aria-hidden="true">{mobileOpen ? "×" : "☰"}</span>
      </button>
      <Link prefetch={false} href="/admin" className={styles.shellBrand} aria-label="STAIGER BG — администрация">
        <Image src="/images/brand/logo-master-white.svg" alt="STAIGER BG" width={148} height={46} priority />
        <span>{t("АДМИНИСТРАЦИЯ")}</span>
      </Link>
      <HeaderTools email={email} roles={roles} isSystemAdmin={isSystemAdmin} photoOnly={photoOnly} reminders={preferences.reminders}/>
    </header>
    <div className={styles.shellBody}>
      {groups.length > 0 && <>
        {mobileOpen && <button className={styles.mobileScrim} aria-label={t("Затвори навигацията")} onClick={() => setMobileOpen(false)} />}
        <aside style={{"--staiger-sidebar-width":sidebarWidth+"px"} as CSSProperties} id="admin-sidebar" className={`${styles.sidebar} ${navStyles.sidebar} ${mobileOpen ? styles.sidebarOpen : ""} ${desktopCollapsed ? styles.sidebarCollapsed+" "+navStyles.compactSidebar : ""}`} aria-label={t("Административна навигация")}>
          <AdminNavigation groups={groups} key={email} photoOnly={photoOnly} pathname={pathname} email={email}
            onToggle={toggleDesktop} onNavigate={()=>setMobileOpen(false)} onClose={()=>setMobileOpen(false)}
            onOpen={()=>{if(window.matchMedia("(max-width:820px)").matches)setMobileOpen(true);else if(desktopCollapsed)toggleDesktop();}} />
        </aside>
        {!desktopCollapsed&&<SidebarResize width={sidebarWidth} onWidthChange={setSidebarWidth}/> }
      </>}
      <main className={styles.workspace} id="admin-main">
        {groups.length > 0 && !pathname.startsWith("/admin/workspace/offer-revisions/") && <div className={styles.breadcrumbs} aria-label={t("Навигационен път")}><span>{t("Администрация")}</span><span aria-hidden="true">/</span>{group && group.label!==title && <><span>{shortNavigationLabel(group.label,locale,t)}</span><span aria-hidden="true">/</span></>}<strong aria-current="page">{shortNavigationLabel(title,locale,t)}</strong></div>}
        {children}
        <footer className={styles.footer}>{t("STAIGER BG · защитена администрация")}</footer>
      </main>
    </div>
  </div>;
}
