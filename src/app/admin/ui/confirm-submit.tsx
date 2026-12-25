"use client";
import type {ButtonHTMLAttributes} from "react";
import {confirmAction} from "@/lib/admin/confirm-action";
export function ConfirmSubmit({message,onClick,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{message:string}){
 return <button {...props} type="submit" onClick={async event=>{
  onClick?.(event);if(event.defaultPrevented)return;
  event.preventDefault();const button=event.currentTarget,form=button.form;
  if(form&&await confirmAction(message))form.requestSubmit(button);
 }}/>;
}
