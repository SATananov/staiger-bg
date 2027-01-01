"use client";
import {createContext,useContext,useEffect,useMemo,useSyncExternalStore,type ReactNode} from "react";
import {documentLocale} from "@/lib/admin/document-preview-language";
import {prepareKnownText} from "@/lib/admin/document-preview-text";
import {guardPreviewDrafts,readPreviewEdits,writePreviewEdit,restorePreviewDrafts,subscribePreviewEdits,serverPreviewEdits} from "@/lib/admin/preview-draft-session";
import type {QuotePreviewLanguage} from "@/lib/admin/quote-preview-language";
import ui from "./document-preview.module.css";
const words={
 bg:{edit:"Преглед и редакция на свободния текст",note:"Оригиналът се запазва. Редакциите са временни за този преглед.",original:"Оригинал"},
 en:{edit:"Review and edit free text",note:"The original is preserved. Edits are temporary for this preview.",original:"Original"},
 el:{edit:"Έλεγχος και επεξεργασία κειμένου",note:"Το πρωτότυπο διατηρείται. Οι αλλαγές είναι προσωρινές.",original:"Πρωτότυπο"},
 sr:{edit:"Pregled i uređivanje teksta",note:"Original se čuva. Izmene su privremene za ovaj pregled.",original:"Original"}
};
const TextContext=createContext<Record<string,string>>({});
export function DocumentTextPreview({previewId,language,texts,children}:{previewId:string;language:QuotePreviewLanguage;texts:readonly (string|null|undefined)[];children:ReactNode}){
 const unique=useMemo(()=>[...new Set(texts.filter((v):v is string=>!!v?.trim()))],[texts]);
 const edits=useSyncExternalStore(subscribePreviewEdits,()=>readPreviewEdits(previewId,language),serverPreviewEdits);
 useEffect(()=>{restorePreviewDrafts();return guardPreviewDrafts();},[]);
 const w=words[documentLocale(language)];
 const values=Object.fromEntries(unique.map(v=>[v,edits[v]??prepareKnownText(v,language)]));
 return <TextContext.Provider value={values}>
  {unique.length>0&&<details className={ui.editor}><summary>{w.edit}</summary><p>{w.note}</p>
   {unique.map((v,i)=><label key={v}><small>{w.original} · {v}</small>
    <textarea aria-label={w.edit+" "+(i+1)} value={values[v]} onChange={e=>{
     const value=e.target.value;
     writePreviewEdit(previewId,language,v,value,prepareKnownText(v,language));
    }}/>
   </label>)}
  </details>}
  {children}
 </TextContext.Provider>;
}
export function PreviewText({value}:{value:string|null|undefined}){
 const values=useContext(TextContext);
 return <>{value?values[value]??value:""}</>;
}
