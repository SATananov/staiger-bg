"use client";
import {usePathname} from "next/navigation";

import Link from "next/link";
import {createContext,useCallback,useContext,useId,useMemo,useRef,useState,useSyncExternalStore,type ReactNode} from "react";
import type {Locale} from "@/config/locales";
import {hrefFor} from "@/lib/routes";
import {CategoryCover} from "@/components/shared/visuals";
import {comparisonRows,compareLimit,equipmentPath,parseEquipmentSelection,selectionIdentity,selectionKey,toggleEquipment,type SelectionItem,type SelectionList,type SelectionState} from "@/services/equipment-selection";
import {equipmentCopy} from "@/services/equipment-selection-copy";
import styles from "./equipment-selection.module.css";

const eventName="staiger:equipment-selection";
const volatile=new Map<string,string>();
function snapshot(key:string):string {
  if(volatile.has(key)) return volatile.get(key)!;
  try{return window.localStorage.getItem(key)??"{}";}catch{return "{}";}
}
const serverSnapshot=()=> "{}";
function subscribe(notify:()=>void){
  const onStorage=(event:StorageEvent)=>{
    if(event.key===null) volatile.clear();
    else if(event.key.startsWith("staiger:equipment-selection:v1:")) volatile.delete(event.key);
    notify();
  };
  window.addEventListener("storage",onStorage);
  window.addEventListener(eventName,notify);
  return ()=>{window.removeEventListener("storage",onStorage);window.removeEventListener(eventName,notify);};
}
function write(key:string,state:SelectionState){
  const raw=JSON.stringify(state);
  try{window.localStorage.setItem(key,raw);volatile.delete(key);}catch{volatile.set(key,raw);}
  window.dispatchEvent(new Event(eventName));
}
function useSelection(locale:Locale){
  const key=selectionKey(locale);
  const read=useCallback(()=>snapshot(key),[key]);
  const raw=useSyncExternalStore(subscribe,read,serverSnapshot);
  const state=useMemo(()=>parseEquipmentSelection(raw),[raw]);
  const toggle=(list:SelectionList,item:SelectionItem)=>{
    const current=parseEquipmentSelection(snapshot(key));
    const result=toggleEquipment(current,list,item);
    if(result.state!==current) write(key,result.state);
    return result.result;
  };
  const clear=()=>write(key,{...parseEquipmentSelection(snapshot(key)),compare:[]});
  return {state,toggle,clear};
}
export function EquipmentSelectionActions({item,locale}:{item:SelectionItem|null;locale:Locale}){
  const {state,toggle}=useSelection(locale),c=equipmentCopy[locale];
  const [message,setMessage]=useState("");
  if(!item) return null;
  const id=selectionIdentity(item);
  const selected=(list:SelectionList)=>state[list].some(i=>selectionIdentity(i)===id);
  const change=(list:SelectionList)=>{
    const result=toggle(list,item);
    setMessage(result==="scope"?c.scope:result==="full"?(list==="compare"?c.compareFull:c.favoritesFull):result==="added"?c.saved:c.removed);
  };
  return <div className={styles.actions}>
    <button type="button" aria-pressed={selected("favorites")} aria-label={c.favorites+": "+item.title} onClick={()=>change("favorites")}><span aria-hidden="true">{selected("favorites")?"♥":"♡"}</span>{c.favorites}</button>
    <button type="button" aria-pressed={selected("compare")} aria-label={c.compare+": "+item.title} onClick={()=>change("compare")}><span aria-hidden="true">⇄</span>{c.compare}</button>
    <span className={message===c.scope||message===c.compareFull||message===c.favoritesFull?styles.feedback:styles.srOnly} role="status">{message}</span>
  </div>;
}
function SelectedPhoto({item}:{item:SelectionItem}){
  return <div className={styles.photo}><CategoryCover image={item.image}/></div>;
}
const FavoritesContext=createContext<{count:number;dialogId:string;openFavorites:()=>void}|null>(null);

export function EquipmentFavoritesTrigger({locale}:{locale:Locale}){
  const selection=useContext(FavoritesContext),c=equipmentCopy[locale];
  if(!selection) return null;
  const label=c.favorites+" ("+selection.count+")";
  return <button type="button" className={styles.headerFavorites} aria-label={label} title={label} aria-haspopup="dialog" aria-controls={selection.dialogId} onClick={selection.openFavorites}>
    <svg viewBox="0 0 24 24" fill={selection.count>0?"currentColor":"none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg>
    <span className={styles.headerLabel}>{c.favorites}</span><span className={styles.favoriteCount} data-selected={selection.count>0}>{selection.count}</span>
  </button>;
}

export function EquipmentSelectionDock({locale,children}:{locale:Locale;children:ReactNode}){
  const {state,toggle,clear}=useSelection(locale),c=equipmentCopy[locale];
  const dialog=useRef<HTMLDialogElement>(null),heading=useId(),dialogId=useId();
  const [mode,setMode]=useState<"favorites"|"compare">("favorites");
  const [onlyDifferences,setOnlyDifferences]=useState(false);
  const [message,setMessage]=useState("");
  const pathname=usePathname();
  const showDock=/^\/(?:bg|en|el|sr)\/(?:sales|rentals)(?:\/|$)/.test(pathname??"");
  const count=state.compare.length;
  const allRows=comparisonRows(state.compare);
  const rows=onlyDifferences?allRows.filter(row=>row.different):allRows;
  const open=useCallback((next:"favorites"|"compare")=>{
    setMode(next);setOnlyDifferences(false);setMessage("");
    if(dialog.current&&!dialog.current.open) dialog.current.showModal();
  },[]);
  const openFavorites=useCallback(()=>open("favorites"),[open]);
  const favoritesContext=useMemo(()=>({count:state.favorites.length,dialogId,openFavorites}),[state.favorites.length,dialogId,openFavorites]);
  const close=()=>dialog.current?.close();
  const toggleFromFavorites=(item:SelectionItem)=>{
    const result=toggle("compare",item);
    setMessage(result==="scope"?c.scope:result==="full"?c.compareFull:result==="added"?c.saved:c.removed);
  };
  return <FavoritesContext.Provider value={favoritesContext}>
    {children}
    {showDock&&count>0&&<aside className={styles.dock} aria-label={c.comparison}>
      <div className={styles.compareDock}>
        <div className={styles.chips}>{state.compare.map(item=><span className={styles.chip} key={selectionIdentity(item)}><span title={item.title}>{item.title}</span><button type="button" aria-label={c.remove+": "+item.title} onClick={()=>toggle("compare",item)}>×</button></span>)}</div>
        <button type="button" className={styles.primary} onClick={()=>open("compare")}>{c.compare} ({count}/{compareLimit})</button>
        <button type="button" className={styles.clear} onClick={clear} aria-label={c.clear} title={c.clear}>×</button>
      </div>
    </aside>}
    <dialog id={dialogId} ref={dialog} className={styles.dialog} aria-labelledby={heading}>
      <header className={styles.dialogHeader}><h2 id={heading}>{mode==="favorites"?c.favorites:c.comparison}</h2><button className={styles.close} type="button" onClick={close} aria-label={c.close}>×</button></header>
      {mode==="favorites"?<>
        {state.favorites.length===0?<p className={styles.empty}>{c.empty}</p>:<ul className={styles.favorites}>{state.favorites.map(item=><li key={selectionIdentity(item)}>
          <SelectedPhoto item={item}/>
          <div className={styles.favoriteTitle}><small>{c[item.kind]}</small><Link href={hrefFor(locale,equipmentPath(item))} onClick={close}>{item.title}</Link></div>
          <div className={styles.favoriteActions}><button type="button" aria-pressed={state.compare.some(i=>selectionIdentity(i)===selectionIdentity(item))} onClick={()=>toggleFromFavorites(item)}>{c.compare}</button><button type="button" aria-label={c.remove+": "+item.title} onClick={()=>toggle("favorites",item)}>{c.remove}</button></div>
        </li>)}</ul>}
        <p role="status" className={styles.status}>{message}</p>
        {count>0&&<button type="button" className={styles.primary} onClick={()=>{setMode("compare");setOnlyDifferences(false);setMessage("");}}>{c.compare} ({count}/{compareLimit})</button>}
      </>:<>
        <p className={styles.scope}>{c.scope}</p>
        {count<2?<p className={styles.empty}>{c.select}</p>:<label className={styles.differences}><input type="checkbox" checked={onlyDifferences} onChange={event=>setOnlyDifferences(event.target.checked)}/>{c.differences}</label>}
        {count>0&&<div className={styles.tableScroll} role="region" aria-label={c.comparison} tabIndex={0}><table className={styles.table}>
          <caption className={styles.srOnly}>{c.comparison}</caption>
          <thead><tr><th scope="col">{c.spec}</th>{state.compare.map(item=><th scope="col" key={selectionIdentity(item)}><SelectedPhoto item={item}/><Link href={hrefFor(locale,equipmentPath(item))} onClick={close}>{item.title}</Link><button type="button" className={styles.remove} aria-label={c.remove+": "+item.title} onClick={()=>toggle("compare",item)}>{c.remove} ×</button></th>)}</tr></thead>
          <tbody>{count>=2&&rows.map(row=><tr key={row.key} className={row.different?styles.different:undefined}><th scope="row">{row.label}{row.unit?" ("+row.unit+")":""}</th>{row.values.map((value,i)=><td key={selectionIdentity(state.compare[i])}>{value===null?"—":value}</td>)}</tr>)}</tbody>
        </table></div>}
        {count>=2&&!rows.length&&<p className={styles.empty}>{onlyDifferences&&allRows.length?c.noDifferences:c.noRows}</p>}
        {count>0&&<button type="button" className={styles.clearAll} onClick={clear}>{c.clear}</button>}
      </>}
      <p className={styles.note}>{c.note}</p>
    </dialog>
  </FavoritesContext.Provider>;
}
