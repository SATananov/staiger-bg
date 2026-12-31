import Image from "next/image";
import Link from "next/link";
import { navigationFor } from "@/lib/admin/navigation-access";
import { getStaffAccess } from "@/lib/admin/access";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { StaffRole } from "@/lib/admin/permissions";
import { getAdminPreferences } from "@/lib/admin/preferences-server";
import { getAdminLocale } from "@/lib/admin/admin-locale-server";
import { AdminLocaleProvider } from "@/lib/admin/admin-locale-context";
import { AdminShellClient } from "./admin-shell-client";
import styles from "./admin.module.css";

export async function AdminFrame({ children, signedIn = false, staff }: { children: React.ReactNode; signedIn?: boolean; staff?: { email: string; roles: StaffRole[]; isSystemAdmin?: boolean; photoOnly?: boolean } }) {
  if (signedIn) {
    // The individual page remains responsible for authorization. This read only
    // supplies the shell with the current account's role-aware navigation.
    const access = await getStaffAccess();
    const roles = staff?.roles ?? (access?.ok ? access.context.roles : []);
    const email = staff?.email ?? (access?.ok ? access.context.email : "");
    let isSystemAdmin = staff?.isSystemAdmin ?? false;
    if (staff?.isSystemAdmin === undefined && roles.includes("owner")) {
      try {
        const client = access?.ok ? access.context.client : await createSupabaseServerClient();
        const { data, error } = await client.rpc("phase_foundation_current_authority");
        isSystemAdmin = !error && data?.is_super_admin === true && data?.technical_access === true && data?.aal2 === true;
      } catch { /* Do not infer identity from roles or name. */ }
    }
    const groups=access.ok?await navigationFor(access.context):[];
    const locale=await getAdminLocale();
    return <AdminLocaleProvider locale={locale}><AdminShellClient groups={groups} email={email} roles={roles} isSystemAdmin={isSystemAdmin} photoOnly={staff?.photoOnly??(access?.ok?access.context.photoOnly:false)} preferences={await getAdminPreferences()}>{children}</AdminShellClient></AdminLocaleProvider>;
  }

  return <div className={styles.root}>
    <header className={`${styles.header} ${styles.authHeader}`}>
      <Link href="/admin/login" className={styles.brand} aria-label="STAIGER BG — администрация">
        <Image src="/images/brand/logo-master-white.svg" alt="STAIGER BG" width={148} height={46} priority />
        <span>СЛУЖЕБЕН ДОСТЪП</span>
      </Link>
    </header>
    <main className={`${styles.main} ${styles.authMain}`}>{children}</main>
    <footer className={styles.footer}>STAIGER BG · ограничен служебен достъп</footer>
  </div>;
}

export function Feedback({ children, ok = false }: { children: React.ReactNode; ok?: boolean }) {
  return <p className={`${styles.notice} ${ok ? styles.ok : ""}`} role={ok ? "status" : "alert"}>{children}</p>;
}

export { styles as adminStyles };
