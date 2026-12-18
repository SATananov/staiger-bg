"use client";
import {useAdminLocale} from "./admin-locale-context";
export function AdminOption({text,value,disabled=false}:{text:string;value:string;disabled?:boolean}){
  const {t}=useAdminLocale();
  return <option value={value} disabled={disabled}>{t(text)}</option>;
}
