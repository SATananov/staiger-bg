"use client";
import {useState} from "react";
import {DateTimeField} from "./date-time-field";
import {rentalText,PERIODS} from "@/lib/admin/rental-labels";
import type {QuoteTerms} from "@/lib/admin/client-quote";
import type {Locale} from "@/config/locales";
import styles from "@/app/admin/admin.module.css";

const languageFor={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"} as const;
export function RentalFields({terms,locale}:{terms:QuoteTerms;locale:Locale}){
 const l=rentalText(languageFor[locale]);
 const [period,setPeriod]=useState(terms.period??"");
 return <fieldset className={styles.section}><legend>{l.period}</legend>
  <label className={styles.field}>{l.period}<select name="period" value={period} onChange={e=>setPeriod(e.target.value)}>
   <option value="">—</option>{PERIODS.map(p=><option key={p} value={p}>{l[p]}</option>)}
  </select></label>
  {(["start","end"] as const).map(k=><DateTimeField key={k} name={k} label={l[k]} locale={locale} initial={terms[k]??""}/>)}
  {period&&<label className={styles.field}>{l.hours}<input name="included_hours" inputMode="decimal" maxLength={8} defaultValue={terms.included_hours??""}/></label>}
  {!period&&<input type="hidden" name="included_hours" value={terms.included_hours??""}/>}
  <label className={styles.field}>{l.operator}<select name="operator" defaultValue={terms.operator??"by_agreement"}>
   {(["included","without","by_agreement"] as const).map(v=><option key={v} value={v}>{l[v]}</option>)}
  </select></label>
  <label className={styles.field}>{l.deposit}<input name="deposit" inputMode="decimal" maxLength={13} defaultValue={terms.deposit??""}/></label>
 </fieldset>;
}
