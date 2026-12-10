"use client";

import { useId, useRef } from "react";
import styles from "../admin.module.css";

export function ConfirmDialog({ triggerLabel, title, description, confirmLabel, cancelLabel = "Отказ", onConfirm, destructive = false }: {
  triggerLabel: string;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  destructive?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  return <>
    <button className={destructive ? styles.button : styles.secondary} type="button" onClick={() => dialog.current?.showModal()}>{triggerLabel}</button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}>
      <h2 id={`${id}-title`}>{title}</h2><p id={`${id}-description`}>{description}</p>
      <div className={styles.actions}>
        <button className={styles.secondary} type="button" onClick={() => dialog.current?.close()}>{cancelLabel}</button>
        <button className={destructive ? styles.button : styles.secondary} type="button" onClick={() => { dialog.current?.close(); onConfirm(); }}>{confirmLabel}</button>
      </div>
    </dialog>
  </>;
}
