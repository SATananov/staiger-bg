"use client";
import ui from "./service.module.css";
export function PrintButton(){return <button className={ui.primary} onClick={()=>window.print()}>Печат / Запази като PDF</button>}
