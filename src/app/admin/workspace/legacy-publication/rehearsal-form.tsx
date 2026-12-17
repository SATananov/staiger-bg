"use client";

import { useActionState } from "react";
import { LEGACY_REHEARSAL_CONFIRMATION } from "@/services/cloud-catalog/legacy-rehearsal";
import styles from "../../admin.module.css";
import { rehearseLegacyAction } from "./actions";

export function LegacyRehearsalForm() {
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof rehearseLegacyAction>>, FormData>(rehearseLegacyAction, { status: "idle", message: "" });
  return <form className={styles.form} action={action}>
    <fieldset className={styles.section} disabled={pending}>
      <legend>Тест на наследения каталог — без реално публикуване</legend>
      <label className={styles.field}>Въведете {LEGACY_REHEARSAL_CONFIRMATION}<input name="confirmation" required autoComplete="off" /></label>
      <label className={styles.field}><span><input type="checkbox" name="archive" value="confirmed" required /> Разбирам, че 1 746 от 1 928 предложени връзки са към изображения от стария публичен каталог, които не са индивидуално визуално проверени.</span></label>
      <label className={styles.field}><span><input type="checkbox" name="rollback" value="confirmed" required /> Потвърждавам само теста с rollback. Не разрешавам реална публикация от тази страница.</span></label>
      <button className={styles.button} type="submit" disabled={pending || state.status === "pass"}>{pending ? "Проверка и автоматичен rollback…" : "Тествай 294 наследени обяви и върни промените"}</button>
    </fieldset>
    {state.message && <p className={`${styles.notice} ${state.status === "pass" ? styles.ok : ""}`} role="status">{state.message}</p>}
  </form>;
}
