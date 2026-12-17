"use client";

import { useActionState } from "react";
import { LEGACY_RELEASE_CONFIRMATION, LEGACY_WITHDRAW_CONFIRMATION } from "@/services/cloud-catalog/legacy-release";
import styles from "../../admin.module.css";
import { publishLegacyAction, withdrawLegacyAction } from "./release-actions";

export function LegacyReleaseForm() {
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof publishLegacyAction>>, FormData>(publishLegacyAction, { status: "idle", message: "" });
  return <form className={styles.form} action={action}>
    <fieldset className={styles.section} disabled={pending}>
      <legend>Реално публикуване — наследен каталог</legend>
      <p>Публикуват се още 293 обяви, общо 294 с Compair. Новите обяви стават достъпни веднага в свързания публичен сайт. Оригиналите и служебните документи остават частни.</p>
      <p>Редакцията на публикувани машини предстои в Phase 08.7. Оттеглянето на целия пакет е позволено само ако данните не са променяни след публикацията.</p>
      <label className={styles.field}>Въведете {LEGACY_RELEASE_CONFIRMATION}<input name="confirmation" required autoComplete="off" /></label>
      <label className={styles.field}><span><input type="checkbox" name="archive" value="confirmed" required /> Разбирам, че 1 746 архивни галерийни връзки не са индивидуално визуално проверени.</span></label>
      <label className={styles.field}><span><input type="checkbox" name="release" value="confirmed" required /> Потвърждавам реалното публикуване на наследения каталог, а не тест с rollback.</span></label>
      <button className={styles.button} type="submit" disabled={pending || state.status !== "idle"}>{pending ? "Публикуване и проверка на оттеглянето…" : "Публикувай наследения каталог"}</button>
    </fieldset>
    {state.message && <p className={`${styles.notice} ${state.status === "pass" ? styles.ok : ""}`} role="status">{state.message}</p>}
  </form>;
}

export function LegacyWithdrawalForm() {
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof withdrawLegacyAction>>, FormData>(withdrawLegacyAction, { status: "idle", message: "" });
  return <form className={styles.form} action={action}>
    <fieldset className={styles.section} disabled={pending}>
      <legend>Оттегляне на наследения каталог</legend>
      <p>Връща 293 обяви и техните данни в чернова. Compair остава публикуван. Не изтрива файлове и не връща номерата на версиите назад. При последващи промени операцията спира за преглед.</p>
      <label className={styles.field}>Въведете {LEGACY_WITHDRAW_CONFIRMATION}<input name="confirmation" required autoComplete="off" /></label>
      <label className={styles.field}><span><input type="checkbox" name="withdraw" value="confirmed" required /> Потвърждавам оттеглянето на всички 293 наследени обяви.</span></label>
      <button className={styles.secondary} type="submit" disabled={pending || state.status !== "idle"}>{pending ? "Оттегляне…" : "Оттегли наследения каталог"}</button>
    </fieldset>
    {state.message && <p className={`${styles.notice} ${state.status === "pass" ? styles.ok : ""}`} role="status">{state.message}</p>}
  </form>;
}
