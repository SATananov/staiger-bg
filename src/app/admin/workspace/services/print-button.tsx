"use client";
import ui from "./service.module.css";
export function PrintButton({label="Печат / Запази като PDF"}:{label?:string}){return <button className={ui.primary} onClick={()=>window.print()}>{label}</button>}
