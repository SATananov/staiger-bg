import type {QuotePreviewLanguage} from "./quote-preview-language";
type Edits=Record<string,string>;
type Drafts=Record<string,Partial<Record<QuotePreviewLanguage,Edits>>>;
const storageKey="staiger-preview-draft-transfer-v1";
let drafts:Drafts={};
const emptyEdits:Edits={};
const listeners=new Set<()=>void>();
const notify=()=>{for(const listener of listeners)listener();};
export const subscribePreviewEdits=(listener:()=>void)=>{listeners.add(listener);return ()=>{listeners.delete(listener);};};
export const serverPreviewEdits=()=>emptyEdits;
let restored=false;
let transferring=false;
let transferTimer:ReturnType<typeof setTimeout>|undefined;
const hasEdits=()=>Object.values(drafts).some(langs=>Object.values(langs).some(edits=>!!edits&&Object.keys(edits).length>0));
function scope(url:URL){return JSON.stringify([url.pathname,url.searchParams.getAll("doc").sort()]);}
export function restorePreviewDrafts(){
 if(restored||typeof window==="undefined")return;
 restored=true;
 try{
  const raw=window.sessionStorage.getItem(storageKey);
  window.sessionStorage.removeItem(storageKey);
  if(!raw)return;
  const transfer=JSON.parse(raw) as {scope?:string;time?:number;drafts?:Drafts};
  if(transfer.scope===scope(new URL(window.location.href))&&typeof transfer.time==="number"&&Date.now()-transfer.time<60000&&transfer.drafts&&typeof transfer.drafts==="object"){drafts=transfer.drafts;notify();}
 }catch{/* Storage may be unavailable. */}
}
export function readPreviewEdits(id:string,language:QuotePreviewLanguage):Edits{
 return drafts[id]?.[language]??emptyEdits;
}
export function writePreviewEdit(id:string,language:QuotePreviewLanguage,original:string,value:string,initial:string){
 const edits={...drafts[id]?.[language]};
 if(value===initial)delete edits[original];else edits[original]=value;
 drafts={...drafts,[id]:{...drafts[id],[language]:edits}};notify();
}
export function stagePreviewLanguageChange(action:string):boolean{
 restorePreviewDrafts();
 if(!hasEdits())return true;
 try{
  const current=new URL(window.location.href),target=new URL(action,current);
  if(target.origin!==current.origin||target.pathname!==current.pathname)return false;
  window.sessionStorage.setItem(storageKey,JSON.stringify({scope:scope(current),time:Date.now(),drafts}));
  transferring=true;
  if(transferTimer)clearTimeout(transferTimer);
  transferTimer=setTimeout(()=>{transferring=false;try{window.sessionStorage.removeItem(storageKey);}catch{}},15000);
  return true;
 }catch{return false;}
}
let guardUsers=0;
let removeGuard:(()=>void)|undefined;
export function guardPreviewDrafts(){
 if(++guardUsers===1)removeGuard=installGuard();
 return ()=>{if(--guardUsers===0){removeGuard?.();removeGuard=undefined;}};
}
function installGuard(){
 const before=(e:BeforeUnloadEvent)=>{if(!transferring&&hasEdits()){e.preventDefault();e.returnValue="";}};
 // Chromium's Navigation API also covers client-side Next.js navigation.
 type NavigationEvent=Event & {destination:{url:string;sameDocument:boolean}};
 type NavigationTarget={addEventListener:(name:string,fn:(event:NavigationEvent)=>void)=>void;removeEventListener:(name:string,fn:(event:NavigationEvent)=>void)=>void};
 const navigation=(window as unknown as {navigation?:NavigationTarget}).navigation;
 const currentScope=scope(new URL(window.location.href));
 const navigate=(e:NavigationEvent)=>{
  if(e.cancelable&&e.destination.sameDocument&&hasEdits()&&scope(new URL(e.destination.url))!==currentScope){
   if(!window.confirm("Имате незапазени редакции на превода. Да напуснете ли прегледа?")){e.preventDefault();return;}
   drafts={};notify();
  }
 };
 const click=(e:MouseEvent)=>{
  if(navigation||!hasEdits()||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const link=(e.target as Element|null)?.closest?.("a[href]") as HTMLAnchorElement|null;
  if(!link||link.target==="_blank")return;
  const url=new URL(link.href,window.location.href);
  if(url.origin!==window.location.origin||scope(url)!==currentScope){
   if(!window.confirm("Имате незапазени редакции на превода. Да напуснете ли прегледа?")){e.preventDefault();e.stopPropagation();}
  }
 };
 window.addEventListener("beforeunload",before);
 navigation?.addEventListener("navigate",navigate);
 document.addEventListener("click",click,true);
 return ()=>{window.removeEventListener("beforeunload",before);navigation?.removeEventListener("navigate",navigate);document.removeEventListener("click",click,true);};
}
