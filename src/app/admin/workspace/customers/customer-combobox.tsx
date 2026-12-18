"use client";
import {useAdminLocale} from "@/lib/admin/admin-locale-context";
import {useId,useRef,useState} from "react";
import styles from "./customer-combobox.module.css";

export function CustomerCombobox({label,name,value,options,onChange,placeholder,maxLength,hint,filter=false}:{
  label:string;name:string;value:string;options:string[];onChange:(value:string)=>void;
  placeholder:string;maxLength:number;hint?:string;filter?:boolean;
}){
  const {t}=useAdminLocale();
  const id=useId();
  const input=useRef<HTMLInputElement>(null);
  const [open,setOpen]=useState(false);
  const [all,setAll]=useState(false);
  const [active,setActive]=useState(-1);
  const items=(filter&&!all&&value?options.filter(o=>o.toLocaleLowerCase().includes(value.toLocaleLowerCase())):options).slice(0,200);
  const choose=(option:string)=>{onChange(option);setOpen(false);setActive(-1);};
  return <div className={styles.root} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false);}}>
    <label htmlFor={id}>{label}</label>
    <div className={styles.control}>
      <input ref={input} id={id} name={name} value={value} maxLength={maxLength} placeholder={placeholder}
        autoComplete="off" role="combobox" aria-expanded={open} aria-controls={id+"-list"}
        aria-autocomplete="list" aria-activedescendant={open&&active>=0&&active<items.length?id+"-option-"+active:undefined}
        onFocus={()=>{setOpen(true);setAll(true);}}
        onChange={e=>{onChange(e.target.value);setOpen(true);setAll(false);setActive(-1);}}
        onKeyDown={e=>{
          if(e.key==="Escape"){setOpen(false);setActive(-1);return;}
          if(e.key==="ArrowDown"||e.key==="ArrowUp"){
            e.preventDefault();setOpen(true);
            const next=e.key==="ArrowDown"?Math.min(active+1,items.length-1):Math.max(active-1,0);
            setActive(next);document.getElementById(id+"-option-"+next)?.scrollIntoView({block:"nearest"});
          } else if(e.key==="Enter"&&open&&active>=0&&items[active]){e.preventDefault();choose(items[active]);}
        }}/>
      <button type="button" className={styles.arrow} aria-label={t("Покажи предложения за ")+label} tabIndex={-1}
        onMouseDown={e=>e.preventDefault()} onClick={()=>{const wasOpen=open;input.current?.focus();setAll(true);setActive(-1);setOpen(!wasOpen);}}>▾</button>
    {open&&<div className={styles.popup}>
      <ul id={id+"-list"} role="listbox" aria-label={label} className={styles.list}>
        {items.map((option,i)=><li key={option} id={id+"-option-"+i} role="option" aria-selected={active===i}
          className={active===i?styles.active:undefined} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(option)}>{option}</li>)}
      </ul>
      {!items.length&&<p className={styles.empty}>{t("Няма предложения. Може да въведете стойност ръчно.")}</p>}
    </div>}
    </div>
    {hint&&<small className={styles.hint}>{hint}</small>}
  </div>;
}
