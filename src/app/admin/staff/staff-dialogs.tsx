"use client";
import { useRef, useState, type ReactNode } from "react";
import { STAFF_ROLE_OPTIONS, staffRoleLabel } from "@/lib/admin/staff-display";
import { eligibleRoles, resultingRoles, type RoleOperation, type StaffRow, type StaffDetails } from "@/lib/admin/staff-workspace";
import type { StaffRole } from "@/lib/admin/permissions";
import { inviteStaffAction, cancelInvitationAction } from "../actions";
import { changeRole, changeSuspension, saveStaffDetails } from "./workspace-actions";
import { PendingButton } from "./pending-button";
import styles from "../admin.module.css";

function Modal({label,title,children,primary=false,onClose}:{label:string;title:string;children:ReactNode;primary?:boolean;onClose?:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  return <>
    <button className={primary?styles.button:styles.secondary} type="button" onClick={()=>dialog.current?.showModal()}>{label}</button>
    <dialog ref={dialog} className={styles.dialog} aria-label={title} onClose={onClose}>
      <div className={styles.staffDialogHeader}><h2>{title}</h2><button className={styles.secondary} type="button" aria-label="Затвори" onClick={()=>dialog.current?.close()}>×</button></div>
      {children}
    </dialog>
  </>;
}
export function InviteDialog({email="",role=""}:{email?:string;role?:StaffRole|""}) {
  return <Modal label={email?"Нова покана":"+ Покани служител"} title="Покана за служител" primary={!email}>
    <p>Поканата е валидна 7 дни. Получателят потвърждава имейла и настройва двустепенна защита.</p>
    <form action={inviteStaffAction} className={styles.form}>
      <label className={styles.field}>Служебен имейл<input name="email" type="email" defaultValue={email} maxLength={254} required/></label>
      <label className={styles.field}>Роля<select name="role" defaultValue={role} required><option value="" disabled>Изберете роля</option>{STAFF_ROLE_OPTIONS.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
      <PendingButton>Изпрати покана</PendingButton>
    </form>
  </Modal>;
}
export function CancelInviteDialog({id,email}:{id:string;email:string}) {
  return <Modal label="Отмени" title="Отмяна на покана"><p>Поканата за {email} ще бъде отменена.</p><form action={cancelInvitationAction} className={styles.form}><input type="hidden" name="invitationId" value={id}/><PendingButton>Потвърди отмяната</PendingButton></form></Modal>;
}
function ExpectedState({row}:{row:StaffRow}) {
  return <><input type="hidden" name="userId" value={row.user_id}/><input type="hidden" name="expectedRoles" value={JSON.stringify(row.roles)}/><input type="hidden" name="expectedDisabled" value={String(!!row.disabled_at)}/></>;
}
export function ProfileFields({details}:{details?:StaffDetails}) {
  return <>
    <input type="hidden" name="version" value={details?.version??0}/>
    <label className={styles.field}>Име и фамилия<input name="fullName" maxLength={140} defaultValue={details?.full_name??""} autoComplete="name"/></label>
    <label className={styles.field}>Длъжност<input name="jobTitle" maxLength={120} defaultValue={details?.job_title??""}/></label>
    <label className={styles.field}>Служебен телефон<input name="workPhone" maxLength={40} type="tel" defaultValue={details?.work_phone??""} autoComplete="tel"/></label>
  </>;
}
export function StaffDetailsForm({row,details}:{row:StaffRow;details?:StaffDetails}) {
  return <Modal label="Профил" title={row.display_name||row.email||"Служебен профил"}>
    <form action={saveStaffDetails} className={styles.form}>
      <input type="hidden" name="userId" value={row.user_id}/><ProfileFields details={details}/>
      <PendingButton>Запази данните</PendingButton>
    </form>
  </Modal>;
}
export function RoleDialog({row,returnToDossier=false}:{row:StaffRow;returnToDossier?:boolean}) {
  const [operation,setOperation]=useState<RoleOperation>("replace");
  const [selected,setSelected]=useState<StaffRole|"">("");
  const options=eligibleRoles(row.roles,operation);
  const after=selected&&options.includes(selected)?resultingRoles(row.roles,operation,selected):null;
  const label=operation==="replace"?"Смени ролята":operation==="add"?"Добави роля":"Отнеми роля";
  return <Modal label={returnToDossier?"Промени ролите":"Роли"} title={"Роли на "+(row.display_name||row.email||"служителя")} onClose={()=>{setOperation("replace");setSelected("");}}>
    <form action={changeRole} className={styles.form}>
      <ExpectedState row={row}/>{returnToDossier&&<input type="hidden" name="returnToDossier" value="true"/>}
      <label className={styles.field}>Действие<select name="operation" value={operation} onChange={event=>{setOperation(event.target.value as RoleOperation);setSelected("");}}><option value="replace">Смени ролята</option><option value="add">Добави роля</option><option value="remove">Отнеми роля</option></select></label>
      <label className={styles.field}>Роля<select name="role" value={selected} onChange={e=>setSelected(e.target.value as StaffRole|"")} required><option value="" disabled>Изберете роля</option>{options.map(role=><option key={role} value={role}>{staffRoleLabel(role)}</option>)}</select></label>
      {!options.length&&<p>Няма подходящи роли за това действие.</p>}
      <div className={styles.staffRolePreview}><span>Сега: {row.roles.map(staffRoleLabel).join(", ")||"Без предоставени права"}</span>{after&&<strong>След промяната: {after.map(staffRoleLabel).join(", ")||"Без предоставени права"}</strong>}</div>
      <PendingButton disabled={!after}>{label}</PendingButton>
    </form>
  </Modal>;
}
export function SuspensionDialog({row,returnToDossier=false}:{row:StaffRow;returnToDossier?:boolean}) {
  const suspend=!row.disabled_at;
  return <Modal label={suspend?"Спри достъп":"Възстанови"} title={suspend?"Спиране на достъп":"Възстановяване на достъп"}>
    <p>{suspend?"Достъпът до администрацията ще бъде спрян за ":"Достъпът до разрешените модули ще бъде възстановен за "}{row.display_name||row.email||"служителя"}.</p>
    <form action={changeSuspension} className={styles.form}><ExpectedState row={row}/>{returnToDossier&&<input type="hidden" name="returnToDossier" value="true"/>}<input type="hidden" name="suspended" value={String(suspend)}/><PendingButton>{suspend?"Потвърди спирането":"Възстанови достъп"}</PendingButton></form>
  </Modal>;
}
