"use client";
import { useEffect,useState } from "react";
import type { Locale } from "@/config/locales";
export function BackToTop({locale}:{locale:Locale}) {
  const [visible,setVisible]=useState(false);
  useEffect(()=>{const update=()=>setVisible(window.scrollY>600);const frame=window.requestAnimationFrame(update);window.addEventListener("scroll",update,{passive:true});return()=>{window.cancelAnimationFrame(frame);window.removeEventListener("scroll",update);};},[]);
  const label={bg:"Нагоре",en:"Back to top",el:"Στην κορυφή",sr:"Na vrh"}[locale];
  return visible?<button className="back-to-top" type="button" aria-label={label} title={label} onClick={()=>window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"})}>↑</button>:null;
}
