"use client";

import { useActionState } from "react";
import { PILOT } from "@/services/cloud-catalog/pilot-review";
import styles from "../../admin.module.css";
import { rehearseCompairAction } from "./actions";

export function RehearsalForm() {
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof rehearseCompairAction>>, FormData>(rehearseCompairAction, { status: "idle", message: "" });
  return <form className={styles.form} action={action}>
    <fieldset className={styles.section} disabled={pending}>
      <legend>Основна снимка</legend>
      {PILOT.photos.map(photo => <label key={photo.originalId}>
        <input type="radio" name="main" value={photo.originalId} required /> Снимка {photo.sortOrder + 1}
      </label>)}
    </fieldset>
    <label className={styles.field}>
      <span><input type="checkbox" name="review" value="confirmed" required disabled={pending} /> Прегледах трите снимки и потвърждавам теста без реално публикуване.</span>
    </label>
    <button className={styles.button} type="submit" disabled={pending}>{pending ? "Изпълнява се защитен тест…" : "Тествай публикацията и върни промените"}</button>
    {state.message && <p role="status" className={`${styles.notice} ${state.status === "pass" ? styles.ok : ""}`}>{state.message}</p>}
  </form>;
}
