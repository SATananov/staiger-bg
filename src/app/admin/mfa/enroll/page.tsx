import { redirect } from "next/navigation";
import { requireAuthenticatedPage } from "@/lib/admin/access";
import { MfaEnrollForm } from "../../mfa-forms";
import { AdminFrame, adminStyles as styles } from "../../admin-ui";
import { safeAdminReturnPath } from "@/lib/admin/permissions";

export default async function EnrollMfaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireAuthenticatedPage();
  if (!staff) redirect("/admin/denied");
  const params = await searchParams;
  if (staff.aal === "aal2") redirect(safeAdminReturnPath(typeof params.next === "string" ? params.next : null));
  const { data: factors, error } = await staff.client.auth.mfa.listFactors();
  if (error) redirect("/admin/unavailable");
  if (factors.totp.some((factor) => factor.status === "verified")) redirect(`/admin/mfa/challenge?next=${encodeURIComponent(safeAdminReturnPath(typeof params.next === "string" ? params.next : null))}`);
  return <AdminFrame signedIn><section className={styles.card}>
    <h1>Настройване на двустепенна защита</h1>
    <p className={styles.muted}>За по-сигурен вход настройте приложение за еднократни кодове на телефона си.</p>
    <MfaEnrollForm nextPath={safeAdminReturnPath(typeof params.next === "string" ? params.next : null)} />
  </section></AdminFrame>;
}
