"use client";
import {useSyncExternalStore, type ReactNode} from "react";
import {AdminText} from "@/lib/admin/admin-locale-context";
import styles from "./gallery-view.module.css";

type View = "cards" | "rows";
const key="staiger.admin.machine-gallery.view";
const eventName="staiger-gallery-view";
let fallback:View="cards";
function subscribe(callback:()=>void){
  window.addEventListener("storage",callback);
  window.addEventListener(eventName,callback);
  return ()=>{window.removeEventListener("storage",callback);window.removeEventListener(eventName,callback)};
}
function snapshot():View{
  try {const value=window.localStorage.getItem(key);return value==="rows"||value==="cards"?value:fallback}
  catch{return fallback}
}
function selectView(view:View){
  fallback=view;
  try{window.localStorage.setItem(key,view)}catch{/* Keep the current session preference. */}
  window.dispatchEvent(new Event(eventName));
}
const serverSnapshot=():View=>"cards";

export function GalleryView({children}:{children:ReactNode}){
  const view=useSyncExternalStore(subscribe,snapshot,serverSnapshot);
  return <div className={styles.view} data-view={view}>
    <div className={styles.toolbar}>
      <span><AdminText text="Изглед на галерията"/></span>
      <div className={styles.switch} role="group" aria-label="Изглед на галерията">
        <button type="button" aria-pressed={view==="cards"} onClick={()=>selectView("cards")}><AdminText text="Карти"/></button>
        <button type="button" aria-pressed={view==="rows"} onClick={()=>selectView("rows")}><AdminText text="Редове"/></button>
      </div>
    </div>
    {view==="rows" && <div className={styles.columns} aria-hidden="true"><span><AdminText text="Изображение"/></span><span><AdminText text="Данни и действия"/></span></div>}
    {children}
  </div>;
}
