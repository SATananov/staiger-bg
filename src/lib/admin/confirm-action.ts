"use client";
let active=false;
export function confirmAction(message:string):Promise<boolean>{
 if(active)return Promise.resolve(false);
 active=true;
 return new Promise(resolve=>{
  const lang=document.documentElement.lang.slice(0,2);
  const words=({bg:["Потвърждение","Отказ","Потвърди"],en:["Confirmation","Cancel","Confirm"],el:["Επιβεβαίωση","Ακύρωση","Επιβεβαίωση"],sr:["Potvrda","Odustani","Potvrdi"]} as Record<string,string[]>)[lang]??["Потвърждение","Отказ","Потвърди"];
  const dialog=document.createElement("dialog");
  dialog.setAttribute("aria-label",words[0]);
  dialog.style.cssText="position:fixed;inset:0;margin:auto;width:min(440px,calc(100vw - 28px));box-sizing:border-box;border:1px solid #adc1d1;border-top:4px solid #c92b3e;border-radius:12px;padding:20px;background:white;color:#12334d;box-shadow:0 12px 40px #102f5140;font:inherit;z-index:2147483647";
  const title=document.createElement("h2");title.textContent=words[0];
  title.style.cssText="margin:0 0 10px;font-size:1.2rem;color:#123d60";
  const text=document.createElement("p");text.textContent=message;text.style.cssText="margin:0 0 18px;line-height:1.5";
  const actions=document.createElement("div");actions.style.cssText="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap";
  const cancel=document.createElement("button"),ok=document.createElement("button");
  cancel.type=ok.type="button";cancel.textContent=words[1];ok.textContent=words[2];
  const base="font:inherit;font-weight:650;border-radius:8px;padding:8px 14px;cursor:pointer;";
  cancel.style.cssText=base+"background:white;color:#123d60;border:1px solid #adc1d1";
  ok.style.cssText=base+"background:#123d60;color:white;border:1px solid #123d60";
  const previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
  let done=false;
  const finish=(answer:boolean)=>{
   if(done)return;done=true;active=false;
   if(dialog.open)dialog.close();dialog.remove();previous?.focus();resolve(answer);
  };
  cancel.onclick=()=>finish(false);ok.onclick=()=>finish(true);
  dialog.addEventListener("cancel",e=>{e.preventDefault();finish(false);});
  actions.append(cancel,ok);dialog.append(title,text,actions);document.body.append(dialog);
  dialog.showModal();cancel.focus();
 });
}
