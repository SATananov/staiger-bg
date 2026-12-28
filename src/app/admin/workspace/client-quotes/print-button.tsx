"use client";
import styles from "./print-toolbar.module.css";
export function PrintButton({label}:{label:string}){
 return <button className={styles.button+" "+styles.primary} type="button" onClick={()=>window.print()}>{label}</button>;
}
