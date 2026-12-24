"use client";

import {useEffect,useId,useRef,useState} from "react";
import type {Locale} from "@/config/locales";
import {availabilityOptions,availabilityCopy,type AvailabilityFilter} from "@/services/catalog-availability";
import {availabilityColors} from "@/services/availability-colors";
import styles from "./availability-filter.module.css";

export function AvailabilityFilterControl({locale,initial}:{locale:Locale;initial:AvailabilityFilter|""}) {
  const [value,setValue]=useState<AvailabilityFilter|"">(initial);
  const root=useRef<HTMLDetailsElement>(null);
  const summary=useRef<HTMLElement>(null);
  const id=useId(), copy=availabilityCopy[locale];
  const options=["",...availabilityOptions] as const;
  const name=(key:AvailabilityFilter|"")=>key?copy[key]:copy.all;

  useEffect(()=>{
    const dismiss=(event:PointerEvent)=>{
      if(root.current?.open && event.target instanceof Node && !root.current.contains(event.target)) root.current.open=false;
    };
    document.addEventListener("pointerdown",dismiss);
    return ()=>document.removeEventListener("pointerdown",dismiss);
  },[]);

  return <div className={styles.root}>
    <span className={styles.label} id={id+"-label"}>{copy.label}</span>
    <details ref={root} className={styles.details} onKeyDown={event=>{
      if(event.key==="Escape" && root.current?.open) {
        event.preventDefault();root.current.open=false;summary.current?.focus();
      }
    }}>
      <summary ref={summary} className={styles.summary} aria-labelledby={id+"-label "+id+"-value"}>
        <span className={styles.choice} id={id+"-value"}>
          <span className={styles.dot} aria-hidden="true" style={{background:availabilityColors[value||"unknown"]}}/>
          {name(value)}
        </span>
        <span className={styles.chevron} aria-hidden="true">⌄</span>
      </summary>
      <div className={styles.options} role="group" aria-labelledby={id+"-label"}>
        {options.map(option=><label key={option||"all"} className={styles.option}>
          <input className={styles.radio} type="radio" name="availability" value={option} checked={value===option}
            onChange={()=>{setValue(option);if(root.current)root.current.open=false;summary.current?.focus();}}/>
          <span className={styles.choice}>
            <span className={styles.dot} aria-hidden="true" style={{background:availabilityColors[option||"unknown"]}}/>
            {name(option)}
          </span>
          {value===option&&<span aria-hidden="true">✓</span>}
        </label>)}
      </div>
    </details>
  </div>;
}
