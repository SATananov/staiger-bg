"use client";

import { useActionState } from "react";
import { PILOT } from "@/services/cloud-catalog/pilot-review";
import styles from "../../admin.module.css";
import { publishCompairAction, retractCompairAction } from "./actions";

export function PublicationForm() {
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof publishCompairAction>>, FormData>(publishCompairAction, { status: "idle", message: "" });
  return <form className={styles.form} action={action}>
    <fieldset className={styles.section} disabled={pending}>
      <legend>Реално публикуване — само Compair</legend>
      <p>Основна: снимка 2. Галерия: снимки 2, 3 и 4. След потвърждение обявата и трите снимки стават публично достъпни; останалото остава в чернова.</p>
      <label className={styles.field}>Въведете {PILOT.code}<input name="code" required autoComplete="off" /></label>
      <label className={styles.field}><span><input type="checkbox" name="release" value="confirmed" required /> Потвърждавам реалното публикуване на тази машина.</span></label>
      <button className={styles.button} type="submit" disabled={pending}>{pending ? "Публикува се и се проверява оттеглянето…" : "Публикувай Compair — 1 обява"}</button>
    </fieldset>
    {state.message && <p className={`${styles.notice} ${state.status === "pass" ? styles.ok : ""}`} role="status">{state.message}</p>}
  </form>;
}

export function RetractionForm({ machineVersion, listingVersion }: { machineVersion: number; listingVersion: number }) {
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof retractCompairAction>>, FormData>(retractCompairAction, { status: "idle", message: "" });
  return <form className={styles.form} action={action}>
    <fieldset className={styles.section} disabled={pending}>
      <legend>Оттегляне на пилота</legend>
      <p>Връща Compair, обявата, преводите, категорията и шестте производни в чернова. Не изтрива файлове.</p>
      <input type="hidden" name="machineVersion" value={machineVersion} />
      <input type="hidden" name="listingVersion" value={listingVersion} />
      <label className={styles.field}>Въведете {PILOT.code}<input name="code" required autoComplete="off" /></label>
      <label className={styles.field}><span><input type="checkbox" name="retract" value="confirmed" required /> Потвърждавам оттеглянето на Compair.</span></label>
      <button className={styles.secondary} type="submit" disabled={pending}>{pending ? "Оттегля се…" : "Оттегли от публичния каталог"}</button>
    </fieldset>
    {state.message && <p className={`${styles.notice} ${state.status === "pass" ? styles.ok : ""}`} role="status">{state.message}</p>}
  </form>;
}
