"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { openFloatingDialog } from "@/lib/admin/floating-dialog";
import { STAFF_ROLE_OPTIONS } from "@/lib/admin/staff-display";
import { hasPermission, type StaffRole } from "@/lib/admin/permissions";
import { ROLE_MATRIX } from "@/lib/admin/staff-workspace";
import { createInvitationLink } from "./invitation-link-action";
import admin from "../admin.module.css";
import styles from "./invitation-dialog.module.css";

const descriptions: Record<StaffRole, string> = {
  employee: "Личен профил и преглед на възложените записи в деловодството.",
  clerk: "Вписване, възлагане и обработка в деловодството.",
  editor: "Преглед на каталога и подготовка на съдържание.",
  admin: "Управление на клиенти, съдържание, публикуване и медии.",
  owner: "Управление на служители и широк достъп до административните разрешения.",
};

export function InvitationCreateDialog({ email = "", role = "" }: { email?: string; role?: StaffRole | "" }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const initialized = useRef(false);
  const linkField = useRef<HTMLInputElement>(null);
  const [address, setAddress] = useState(email);
  const [selected, setSelected] = useState<StaffRole | "">(role);
  const [url, setUrl] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  function open() {
    const node = dialog.current;
    if (!node) return;
    openFloatingDialog(node);
    if (!initialized.current) {
      initialized.current = true;
      const width = Math.min(560, Math.max(1, window.innerWidth - 24));
      const height = Math.min(530, Math.max(1, window.innerHeight - 70));
      Object.assign(node.style, {
        width: width + "px", height: height + "px",
        left: Math.max(6, (window.innerWidth - width) / 2) + "px",
        top: Math.max(6, (window.innerHeight - height - 52) / 2) + "px",
      });
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selected) return;
    const data = new FormData(event.currentTarget);
    setBusy(true); setMessage("");
    try {
      const result = await createInvitationLink(data);
      if (result.url) { setUrl(result.url); router.refresh(); }
      else { setMessage(result.error ?? "Неуспешно създаване."); router.refresh(); }
    } catch {
      setMessage("Проверете списъка с покани преди повторен опит.");
      router.refresh();
    } finally { setBusy(false); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(url); setMessage("Връзката е копирана."); }
    catch {
      linkField.current?.focus(); linkField.current?.select();
      setMessage("Копирайте маркираната връзка с Ctrl+C.");
    }
  }

  function close() {
    setUrl(""); setMessage(""); setAddress(email); setSelected(role);
  }

  return <>
    <button data-admin-window-trigger={"staff-invitation-create"} type="button" className={email ? admin.secondary : admin.button} onClick={open}>
      {email ? "Нова покана" : "+ Покани служител"}
    </button>
    <dialog data-admin-window-id={"staff-invitation-create"} data-admin-window-scroll="true" ref={dialog} className={admin.dialog} aria-label="Покана за служител"
      onCancel={event => { if (busy) event.preventDefault(); }} onClose={close}>
      <div className={`admin-window-content admin-window-form-content ${styles.content}`}>
        {url ? <>
          <div className={styles.info}>
            <strong>Поканата е създадена</strong>
            <p>Изпратете личната връзка на {address} по доверен канал. Тя се използва еднократно.</p>
          </div>
          <label className={admin.field}>Връзка за активиране
            <input ref={linkField} readOnly value={url} onFocus={event => event.currentTarget.select()}/>
          </label>
          <div className={styles.actions}>
            <button type="button" className={admin.button} onClick={copy}>Копирай връзката</button>
            <button type="button" className={admin.secondary} onClick={() => dialog.current?.close()}>Затвори</button>
          </div>
        </> : <form className={styles.form} onSubmit={submit}>
          <p className={styles.note}>Създайте еднократна връзка и я изпратете лично на служителя. Имейл няма да бъде изпратен автоматично.</p>
          <label className={admin.field}>Служебен имейл
            <input name="email" type="email" value={address} onChange={event => setAddress(event.target.value)} maxLength={254} required/>
          </label>
          <label className={admin.field}>Роля
            <select name="role" value={selected} onChange={event => setSelected(event.target.value as StaffRole | "")} required>
              <option value="" disabled>Изберете роля</option>
              {STAFF_ROLE_OPTIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          {selected && <div className={styles.info} aria-live="polite">
            <strong>{STAFF_ROLE_OPTIONS.find(item => item.value === selected)?.label}</strong>
            <p>{descriptions[selected]}</p>
            <details><summary>Основни разрешения</summary>
              <ul>{ROLE_MATRIX.filter(item => hasPermission([selected], item.permission)).map(item =>
                <li key={item.permission}>{item.label}{selected === "employee" && item.permission === "registry:read" ? " · само възложени" : ""}</li>)}</ul>
            </details>
          </div>}
          <div className={styles.actions}>
            <button className={admin.button} disabled={busy || !selected}>{busy ? "Създаване…" : "Създай връзка"}</button>
            <button type="button" className={admin.secondary} disabled={busy} onClick={() => dialog.current?.close()}>Затвори</button>
          </div>
        </form>}
        {message && <p className={styles.message} role="status">{message}</p>}
      </div>
    </dialog>
  </>;
}
