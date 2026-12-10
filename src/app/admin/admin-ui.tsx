import Image from "next/image";
import Link from "next/link";
import { getStaffAccess } from "@/lib/admin/access";
import type { StaffRole } from "@/lib/admin/permissions";
import { AdminShellClient } from "./admin-shell-client";
import styles from "./admin.module.css";

export async function AdminFrame({ children, signedIn = false, staff }: { children: React.ReactNode; signedIn?: boolean; staff?: { email: string; roles: StaffRole[] } }) {
  if (signedIn) {
    // The individual page remains responsible for authorization. This read only
    // supplies the shell with the current account's role-aware navigation.
    const access = staff ? null : await getStaffAccess();
    const roles = staff?.roles ?? (access?.ok ? access.context.roles : []);
    const email = staff?.email ?? (access?.ok ? access.context.email : "");
    return <AdminShellClient email={email} roles={roles}>{children}</AdminShellClient>;
  }

  return <div className={styles.root}>
    <header className={styles.header}>
      <Link href="/admin/login" className={styles.brand} aria-label="STAIGER BG — администрация">
        <Image src="/images/brand/logo-master-white.svg" alt="STAIGER BG" width={148} height={46} priority />
        <span>СЛУЖЕБЕН ДОСТЪП</span>
      </Link>
    </header>
    <main className={styles.main}>{children}</main>
    <footer className={styles.footer}>STAIGER BG · ограничен служебен достъп</footer>
  </div>;
}

export function Feedback({ children, ok = false }: { children: React.ReactNode; ok?: boolean }) {
  return <p className={`${styles.notice} ${ok ? styles.ok : ""}`} role="status">{children}</p>;
}

export { styles as adminStyles };
