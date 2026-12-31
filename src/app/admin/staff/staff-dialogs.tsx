"use client";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import { useRef, type ReactNode } from "react";
import { type StaffRow, type StaffDetails } from "@/lib/admin/staff-workspace";
import type { StaffRole } from "@/lib/admin/permissions";
import { cancelInvitationAction } from "../actions";
import { InvitationCreateDialog } from "./invitation-create-dialog";
import { changeSuspension, saveStaffDetails } from "./workspace-actions";
import { PendingButton } from "./pending-button";
import styles from "../admin.module.css";

function Modal({windowKey,label,title,children,primary=false,onClose}:{windowKey:string;label:string;title:string;children:ReactNode;primary?:boolean;onClose?:()=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  return <>
    <button data-admin-window-trigger={windowKey} className={primary?styles.button:label==="Спри достъп"?`${styles.secondary} ${styles.suspendTrigger}`:styles.secondary} type="button" onClick={()=>openFloatingDialog(dialog.current)}>{label}</button>
    <dialog data-admin-window-id={windowKey} data-admin-window-scroll="true" ref={dialog} className={styles.dialog} aria-label={title} onClose={onClose}>
   <div className="admin-window-content admin-window-form-content">
      <div className={styles.staffDialogHeader}><h2>{title}</h2><button className={styles.secondary} type="button" aria-label="Затвори" onClick={()=>dialog.current?.close()}>×</button></div>
      {children}
      </div>
  </dialog>
  </>;
}
export function InviteDialog({email="",role=""}:{email?:string;role?:StaffRole|""}) {
  return <InvitationCreateDialog email={email} role={role}/>;
}
export function CancelInviteDialog({id,email}:{id:string;email:string}) {
  return <Modal windowKey={`staff-invitation-cancel:${id}`} label="Отмени" title="Отмяна на покана"><p>Поканата за {email} ще бъде отменена.</p><form action={cancelInvitationAction} className={styles.form}><input type="hidden" name="invitationId" value={id}/><PendingButton>Потвърди отмяната</PendingButton></form></Modal>;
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
  return <Modal windowKey={`staff-profile:${row.user_id}`} label="Профил" title={row.display_name||row.email||"Служебен профил"}>
    <form action={saveStaffDetails} className={styles.form}>
      <input type="hidden" name="userId" value={row.user_id}/><ProfileFields details={details}/>
      <PendingButton>Запази данните</PendingButton>
    </form>
  </Modal>;
}
export { RoleDialog } from "./role-dialog";
export function SuspensionDialog({row,returnToDossier=false}:{row:StaffRow;returnToDossier?:boolean}) {
  const suspend=!row.disabled_at;
  return <Modal windowKey={`staff-suspension:${row.user_id}`} label={suspend?"Спри достъп":"Възстанови"} title={suspend?"Спиране на достъп":"Възстановяване на достъп"}>
    <p>{suspend?"Достъпът до администрацията ще бъде спрян за ":"Достъпът до разрешените модули ще бъде възстановен за "}{row.display_name||row.email||"служителя"}.</p>
    <form action={changeSuspension} className={styles.form}><ExpectedState row={row}/>{returnToDossier&&<input type="hidden" name="returnToDossier" value="true"/>}<input type="hidden" name="suspended" value={String(suspend)}/><PendingButton>{suspend?"Потвърди спирането":"Възстанови достъп"}</PendingButton></form>
  </Modal>;
}
