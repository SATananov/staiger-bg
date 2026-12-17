"use client";
import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";
import styles from "../admin.module.css";

export function PendingButton({children,disabled=false,secondary=false}:{children:ReactNode;disabled?:boolean;secondary?:boolean}) {
  const {pending}=useFormStatus();
  return <button className={secondary?styles.secondary:styles.button} type="submit" disabled={disabled||pending} aria-busy={pending}>{pending?"Моля, изчакайте…":children}</button>;
}
