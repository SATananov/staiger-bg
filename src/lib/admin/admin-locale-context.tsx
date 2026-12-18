"use client";
import {createContext,useContext,useEffect,useRef,useState} from "react";
import {usePathname,useRouter} from "next/navigation";
import type {Locale} from "@/config/locales";
import {translateAdmin} from "./admin-translations";

type LocaleContext = {
  locale:Locale; changeLocale:(locale:Locale)=>Promise<void>; saving:boolean; failed:boolean;
};
const Context=createContext<LocaleContext>({locale:"bg",changeLocale:async()=>{},saving:false,failed:false});
export function AdminLocaleProvider({locale:initialLocale,children}:{locale:Locale;children:React.ReactNode}) {
  const [locale,setLocale]=useState(initialLocale);
  const [saving,setSaving]=useState(false);
  const [failed,setFailed]=useState(false);
  const busy=useRef(false);
  const pathname=usePathname();
  const router=useRouter();
  useEffect(()=>{document.documentElement.lang=locale;},[locale]);
  async function changeLocale(next:Locale) {
    if(next===locale||busy.current)return;
    const previous=locale;
    busy.current=true;setSaving(true);setFailed(false);setLocale(next);
    try {
      const response=await fetch("/api/admin/locale",{
        method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({locale:next}),
        credentials:"same-origin",cache:"no-store"
      });
      if(!response.ok)throw new Error("Language preference could not be saved");
      // The dashboard translates its labels on the client. Other server-rendered
      // screens still need a refresh to translate their page-specific labels.
      if(pathname!=="/admin")router.refresh();
    } catch {
      setLocale(previous);setFailed(true);
    } finally {busy.current=false;setSaving(false);}
  }
  return <Context.Provider value={{locale,changeLocale,saving,failed}}>{children}</Context.Provider>;
}
export function useAdminLocale() {
  const context=useContext(Context);
  return {...context,t:(text:string)=>translateAdmin(context.locale,text)};
}
export function AdminText({text}:{text:string}) {
  const {t}=useAdminLocale();
  return <>{t(text)}</>;
}
