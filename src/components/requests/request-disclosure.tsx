"use client";
import {useEffect,useRef,useState,type ReactNode} from "react";
import type {Locale} from "@/config/locales";
import styles from "./request-disclosure.module.css";

const words={
 bg:{open:"Изпрати запитване",close:"Затвори формата",confirm:"Имате въведен текст. Да затворим ли формата и да го изтрием?"},
 en:{open:"Send enquiry",close:"Close form",confirm:"You have entered text. Close the form and discard it?"},
 el:{open:"Αποστολή αιτήματος",close:"Κλείσιμο φόρμας",confirm:"Έχετε εισαγάγει κείμενο. Να κλείσει η φόρμα και να διαγραφεί;"},
 sr:{open:"Pošalji upit",close:"Zatvori obrazac",confirm:"Uneli ste tekst. Želite li da zatvorite obrazac i obrišete ga?"}
};
export function RequestDisclosure({locale,children,label,id,barePanel,open:controlled,onOpenChange}:{locale:Locale;children:ReactNode;label?:string;id?:string;barePanel?:boolean;open?:boolean;onOpenChange?:(open:boolean)=>void}){
 const [local,setLocal]=useState(false),open=controlled??local;
 const dirty=useRef(false),panel=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const c=words[locale];
 function change(next:boolean){if(!next&&dirty.current&&!window.confirm(c.confirm))return;
  if(!next)dirty.current=false;
  setLocal(next);onOpenChange?.(next);
  if(!next)requestAnimationFrame(()=>trigger.current?.focus());
 }
 useEffect(()=>{if(open)panel.current?.focus();},[open]);
 useEffect(()=>{
  if(!id)return;
  const reveal=()=>{if(location.hash==="#"+id){setLocal(true);onOpenChange?.(true);}};
  reveal();window.addEventListener("hashchange",reveal);
  return ()=>window.removeEventListener("hashchange",reveal);
 },[id,onOpenChange]);
 return <div id={id} className={styles.root}>
  <button ref={trigger} type="button" className="button button--primary" aria-expanded={open} onClick={()=>change(!open)}>{open?c.close:label??c.open} <span aria-hidden="true">{open?"−":"↓"}</span></button>
  {open&&<div ref={panel} tabIndex={-1} className={barePanel?styles.barePanel:styles.panel} onChangeCapture={e=>{const el=e.target as HTMLInputElement;if(el.name!=="website"&&el.type!=="checkbox")dirty.current=true;}}>{children}
  </div>}
 </div>;
}
