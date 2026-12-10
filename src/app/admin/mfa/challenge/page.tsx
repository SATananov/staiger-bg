import { redirect } from "next/navigation";
import { requireAuthenticatedPage } from "@/lib/admin/access";
import { MfaChallengeForm } from "../../mfa-forms";
import { AdminFrame, adminStyles as styles } from "../../admin-ui";
import { safeAdminReturnPath } from "@/lib/admin/permissions";

export default async function ChallengeMfaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireAuthenticatedPage();
  if (!staff) redirect("/admin/denied");
  const params = await searchParams;
  const next = safeAdminReturnPath(typeof params.next === "string" ? params.next : null);
  if (staff.aal === "aal2") redirect(next);
  return <AdminFrame signedIn><section className={styles.card}>
    <h1>Потвърждаване на MFA</h1>
    <p className={styles.muted}>Въведете текущия код от регистрираното TOTP приложение. Само потвърден фактор повишава сесията до AAL2.</p>
    <MfaChallengeForm nextPath={next} />
  </section></AdminFrame>;
}
