import Image from "next/image";
import Link from "next/link";
import styles from "./admin.module.css";
import { logoutAction } from "./actions";

export function AdminFrame({ children, signedIn = false }: { children: React.ReactNode; signedIn?: boolean }) {
  return <div className={styles.root}>
    <header className={styles.header}>
      <Link href="/admin" className={styles.brand} aria-label="STAIGER BG — администрация">
        <Image src="/images/brand/logo-master-white.svg" alt="STAIGER BG" width={148} height={46} priority />
        <span>СЛУЖЕБЕН ДОСТЪП</span>
      </Link>
      <nav aria-label="Административна навигация">
        {signedIn && <><Link href="/admin">Начало</Link><Link href="/admin/staff">Служители</Link><form action={logoutAction}><button type="submit">Изход</button></form></>}
      </nav>
    </header>
    <main className={styles.main}>{children}</main>
    <footer className={styles.footer}>STAIGER BG · ограничен служебен достъп</footer>
  </div>;
}

export function Feedback({ children, ok = false }: { children: React.ReactNode; ok?: boolean }) {
  return <p className={`${styles.notice} ${ok ? styles.ok : ""}`} role="status">{children}</p>;
}

export { styles as adminStyles };
