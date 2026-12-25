"use client";
export type WindowRecord={requestId?:string;kind?:"preview"|"reply";id:string;title:string;url:string;trigger:string;index:number;
  fields:{index:number;value:string;checked?:boolean}[];left:string;top:string;width:string;height:string};
const key="staiger-admin-minimized-v1";
const callbacks=new Map<string,()=>boolean>();
export function readWindows():WindowRecord[]{
  try{return JSON.parse(sessionStorage.getItem(key)??"[]") as WindowRecord[];}catch{return [];}
}
function write(rows:WindowRecord[]){
  try{sessionStorage.setItem(key,JSON.stringify(rows));}catch{/* storage unavailable */}
  window.dispatchEvent(new Event("admin-windows-changed"));
}
export function clearWindows(){callbacks.clear();write([]);}
export function removeWindow(id:string){callbacks.delete(id);write(readWindows().filter(r=>r.id!==id));}
export function windowTrigger(){
  const el=document.activeElement;
  if(!(el instanceof HTMLButtonElement))return {trigger:"",index:0};
  const trigger=el.textContent?.trim()??"";
  const matches=[...document.querySelectorAll("button")].filter(b=>b.textContent?.trim()===trigger);
  return {trigger,index:matches.indexOf(el)};
}
function inputs(dialog:HTMLDialogElement){
  return [...dialog.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>("input,textarea,select")]
    .filter(e=>!("readOnly" in e && e.readOnly)&&!["hidden","password","file","submit","button"].includes(e.type)&&e.autocomplete!=="one-time-code");
}
export function saveWindow(dialog:HTMLDialogElement,title:string,trigger:{trigger:string;index:number},restore:()=>boolean){
  const url=location.pathname+location.search;
  const id=url+"|"+title+"|"+trigger.index;
  const fields=inputs(dialog).map((e,index)=>({index,value:e.value,
    ...(e instanceof HTMLInputElement&&["checkbox","radio"].includes(e.type)?{checked:e.checked}:{})}));
  const r=dialog.getBoundingClientRect();
  const record={id,title,url,requestId:dialog.dataset.rentalWindowId,kind:dialog.dataset.rentalWindowKind as "preview"|"reply"|undefined,...trigger,fields,left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"};
  callbacks.set(id,restore);
  write([...readWindows().filter(w=>w.id!==id),record]);
  return id;
}
let restoringWindowFields=false;
export function isRestoringWindowFields(){return restoringWindowFields;}
export function restoreFields(dialog:HTMLDialogElement,record:WindowRecord){
  const elements=inputs(dialog);
  restoringWindowFields=true;
  try {
   // Restore ordinary fields before selects so dependent handlers see the complete form.
   const ordered=[...record.fields].sort((a,b)=>Number(elements[a.index] instanceof HTMLSelectElement)-Number(elements[b.index] instanceof HTMLSelectElement));
   for(const field of ordered){
    const e=elements[field.index];if(!e)continue;
    const proto=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:
      e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;
    const property=field.checked===undefined?"value":"checked";
    const value=field.checked??field.value;
    if((property==="checked" && e instanceof HTMLInputElement?e.checked:e.value)===value)continue;
    Object.getOwnPropertyDescriptor(proto,property)?.set?.call(e,value);
    e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));
   }
  } finally {restoringWindowFields=false;}
  const width=Number.parseFloat(record.width),height=Number.parseFloat(record.height);
  const x=Number.parseFloat(record.left),y=Number.parseFloat(record.top);
  // Older records may contain a zero rectangle from a hidden dialog.
  if(Number.isFinite(width)&&Number.isFinite(height)&&Number.isFinite(x)&&Number.isFinite(y)&&width>=280&&height>=180){
    const w=Math.min(width,Math.max(1,window.innerWidth-12));
    const h=Math.min(height,Math.max(1,window.innerHeight-64));
    Object.assign(dialog.style,{left:Math.max(6,Math.min(x,window.innerWidth-w-6))+"px",
      top:Math.max(6,Math.min(y,window.innerHeight-h-58))+"px",width:w+"px",height:h+"px"});
  }
}
export function restoreLocal(id:string){
  const cb=callbacks.get(id);if(!cb)return false;
  if(!cb()){callbacks.delete(id);return false;}
  removeWindow(id);return true;
}
export function pendingWindow(){try{return JSON.parse(sessionStorage.getItem(key+"-pending")??"null") as WindowRecord|null;}catch{return null;}}
export function setPendingWindow(r:WindowRecord|null){
  if(r)sessionStorage.setItem(key+"-pending",JSON.stringify(r));else sessionStorage.removeItem(key+"-pending");
}
