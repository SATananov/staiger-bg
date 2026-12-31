"use client";
import {BulgarianDateInput} from "@/app/admin/ui/bulgarian-date-input";
import {useState} from "react";
import styles from "./editor.module.css";

export function HolidayPeriodFields({start,end,noEndDate}:{start:string;end:string;noEndDate:boolean}){
 const [openEnded,setOpenEnded]=useState(noEndDate);
 return <>
  <div className={styles.grid}>
   <label>От<BulgarianDateInput name="start" defaultValue={start} required/></label>
   <label>До включително<BulgarianDateInput name="end" defaultValue={end} required={!openEnded} readOnly={openEnded} aria-describedby={openEnded?"holiday-period-help":undefined}/></label>
  </div>
  <label className={styles.check}><input type="checkbox" name="noEndDate" checked={openEnded} onChange={event=>setOpenEnded(event.target.checked)}/>Без крайна дата</label>
  {openEnded&&<p id="holiday-period-help">Началната дата се спазва. Поздравът остава активен до ръчно изключване.</p>}
 </>;
}
