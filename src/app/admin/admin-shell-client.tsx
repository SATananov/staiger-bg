"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { visibleAdminNavigation } from "@/lib/admin/phase07-navigation";
import type { StaffRole } from "@/lib/admin/permissions";
import { logoutAction } from "./actions";
import styles from "./admin.module.css";

const roleNames: Record<StaffRole, string> = { owner: "Собственик", admin: "Администратор", editor: "Редактор" };

export function AdminShellClient({ children, email, roles }: { children: React.ReactNode; email: string; roles: StaffRole[] }) {
  const pathname = usePathname() ?? "/admin";
  const [mobileOpen, setMobileOpen] = useState(false);
  const groups = visibleAdminNavigation(roles);
  const active = groups.flatMap((group) => group.items).find((item) => item.href === pathname)
    ?? groups.flatMap((group) => group.items).filter((item) => pathname.startsWith(`${item.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  const title = active?.label ?? (pathname === "/admin" ? "Табло" : "Администрация");

  return <div className={styles.adminShell}>
    <header className={styles.topHeader}>
      <button className={styles.menuToggle} type="button" aria-expanded={mobileOpen} aria-controls="admin-sidebar" aria-label={mobileOpen ? "Затвори навигацията" : "Отвори навигацията"} onClick={() => setMobileOpen((open) => !open)}>
        <span aria-hidden="true">{mobileOpen ? "×" : "☰"}</span>
      </button>
      <Link href="/admin" className={styles.shellBrand} aria-label="STAIGER BG — администрация">
        <Image src="/images/brand/logo-master-white.svg" alt="STAIGER BG" width={148} height={46} priority />
        <span>АДМИНИСТРАЦИЯ</span>
      </Link>
      <div className={styles.userTools}>
        <div className={styles.userIdentity}>
          <strong>{email || "Активиране на профил"}</strong>
          <span>{roles.length ? roles.map((role) => roleNames[role]).join(" · ") : "Защитен служебен достъп"}</span>
        </div>
        <form action={logoutAction}><button className={styles.headerButton} type="submit">Изход</button></form>
      </div>
    </header>
    <div className={styles.shellBody}>
      {groups.length > 0 && <>
        {mobileOpen && <button className={styles.mobileScrim} aria-label="Затвори навигацията" onClick={() => setMobileOpen(false)} />}
        <aside id="admin-sidebar" className={`${styles.sidebar} ${mobileOpen ? styles.sidebarOpen : ""}`} aria-label="Административна навигация">
          <nav>
            {groups.map((group) => <section className={styles.navGroup} key={group.label}>
              <h2>{group.label}</h2>
              <ul>{group.items.map((item) => {
                const isActive = item.href === pathname || (item.href !== "/admin" && pathname.startsWith(`${item.href}/`));
                return <li key={item.href}><Link href={item.href} aria-current={isActive ? "page" : undefined} className={isActive ? styles.navActive : undefined} onClick={() => setMobileOpen(false)}>{item.label}</Link></li>;
              })}</ul>
            </section>)}
          </nav>
        </aside>
      </>}
      <main className={styles.workspace} id="admin-main">
        {groups.length > 0 && <div className={styles.breadcrumbs} aria-label="Навигационен път"><span>Администрация</span><span aria-hidden="true">/</span><strong>{title}</strong></div>}
        {children}
        <footer className={styles.footer}>STAIGER BG · ограничен служебен достъп · PHASE 07 основа</footer>
      </main>
    </div>
  </div>;
}
