"use client";

import { useRef, useState } from "react";
import { openFloatingDialog } from "@/lib/admin/floating-dialog";
import { hasPermission, type StaffRole } from "@/lib/admin/permissions";
import { staffRoleLabel } from "@/lib/admin/staff-display";
import { eligibleRoles, resultingRoles, ROLE_MATRIX, type RoleOperation, type StaffRow } from "@/lib/admin/staff-workspace";
import { changeRole } from "./workspace-actions";
import { PendingButton } from "./pending-button";
import admin from "../admin.module.css";
import styles from "./role-dialog.module.css";

export function RoleDialog({ row, returnToDossier = false }: { row: StaffRow; returnToDossier?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const initialized = useRef(false);
  const [operation, setOperation] = useState<RoleOperation>("replace");
  const [selected, setSelected] = useState<StaffRole | "">("");
  const options = eligibleRoles(row.roles, operation);
  const after = selected && options.includes(selected) ? resultingRoles(row.roles, operation, selected) : null;
  const added = after ? ROLE_MATRIX.filter(item => !hasPermission(row.roles, item.permission) && hasPermission(after, item.permission)) : [];
  const removed = after ? ROLE_MATRIX.filter(item => hasPermission(row.roles, item.permission) && !hasPermission(after, item.permission)) : [];
  const name = row.display_name || row.email || "Служител";
  const action = operation === "replace" ? "Смени ролята" : operation === "add" ? "Добави роля" : "Отнеми роля";

  function open() {
    const node = dialog.current;
    if (!node) return;
    openFloatingDialog(node);
    if (!initialized.current) {
      initialized.current = true;
      const width = Math.min(540, Math.max(1, window.innerWidth - 24));
      const height = Math.min(510, Math.max(1, window.innerHeight - 70));
      Object.assign(node.style, {
        width: width + "px", height: height + "px",
        left: Math.max(6, (window.innerWidth - width) / 2) + "px",
        top: Math.max(6, (window.innerHeight - height - 52) / 2) + "px",
      });
    }
  }

  return <>
    <button data-admin-window-trigger={`staff-roles:${row.user_id}`} type="button" className={admin.secondary} onClick={open}>{returnToDossier ? "Промени ролите" : "Роли"}</button>
    <dialog data-admin-window-id={`staff-roles:${row.user_id}`} ref={dialog} data-admin-window-scroll="true" className={admin.dialog} aria-label={"Промяна на роли · " + name}
      onClose={() => { setOperation("replace"); setSelected(""); }}>
      <div className={`admin-window-content admin-window-form-content ${styles.content}`}>
        <p className={styles.person}>{name}</p>
        <form action={changeRole} className={styles.form}>
          <input type="hidden" name="userId" value={row.user_id}/>
          <input type="hidden" name="expectedRoles" value={JSON.stringify(row.roles)}/>
          <input type="hidden" name="expectedDisabled" value={String(!!row.disabled_at)}/>
          {returnToDossier && <input type="hidden" name="returnToDossier" value="true"/>}
          <label className={admin.field}>Действие
            <select name="operation" value={operation} onChange={event => { setOperation(event.target.value as RoleOperation); setSelected(""); }}>
              <option value="replace">Смени ролята</option>
              <option value="add">Добави роля</option>
              <option value="remove">Отнеми роля</option>
            </select>
          </label>
          <label className={admin.field}>Роля
            <select name="role" required value={selected} onChange={event => setSelected(event.target.value as StaffRole | "")}>
              <option value="" disabled>Изберете роля</option>
              {options.map(role => <option key={role} value={role}>{staffRoleLabel(role)}</option>)}
            </select>
          </label>
          {!options.length && <p>Няма подходящи роли за това действие.</p>}
          <div className={styles.preview} aria-live="polite">
            <p><strong>Сега</strong> · {row.roles.map(staffRoleLabel).join(", ") || "Без роли"}</p>
            {after && <>
              <p><strong>След промяната</strong> · {after.map(staffRoleLabel).join(", ") || "Без роли"}</p>
              {row.disabled_at && <p>Достъпът е спрян. Промяната на ролите няма да го възстанови.</p>}
              {!!added.length && <div className={styles.gain}><strong>Добавени разрешения</strong><ul>{added.map(item => <li key={item.permission}>{item.label}</li>)}</ul></div>}
              {!!removed.length && <div className={styles.loss}><strong>Отнети разрешения</strong><ul>{removed.map(item => <li key={item.permission}>{item.label}</li>)}</ul></div>}
              {!added.length && !removed.length && <p>Няма промяна в основните разрешения.</p>}
              <small>Прегледът показва основните разрешения по роли. Някои действия имат допълнителни проверки.</small>
            </>}
          </div>
          <div className={styles.footer}><PendingButton disabled={!after}>{action}</PendingButton></div>
        </form>
      </div>
    </dialog>
  </>;
}
