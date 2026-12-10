import Link from "next/link";
import { AdminFrame, adminStyles as styles } from "../admin-ui";

export default async function AccessDeniedPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <AdminFrame><section className={styles.card}>
    <h1>Няма разрешен достъп</h1>
    <p className={styles.muted}>{params.invite ? "Поканата липсва, е изтекла или не е предназначена за потвърдения профил." : "Профилът няма активна служебна роля или липсва необходимото разрешение."}</p>
    <Link href="/admin/login">Към вход</Link>
  </section></AdminFrame>;
}
