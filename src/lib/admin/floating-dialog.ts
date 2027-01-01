"use client";
import {saveWindow,removeWindow,pendingWindow,setPendingWindow,restoreFields} from "./window-session";


// Non-modal administrative form windows. The native dialog retains its form
// elements and close events throughout moving and minimizing.
let top = 1000;
const installed = new WeakSet<HTMLDialogElement>();
const gap = 6;
export function calculateFloatingArea(width:number,height:number,headerBottom:number,dockTop:number) {
  const left = Math.min(gap, Math.max(0, width / 4));
  const top = Math.min(Math.max(0, height - 1), Math.max(0, headerBottom) + gap);
  const bottom = Math.max(top + 1, Math.min(height, dockTop) - gap);
  return {left, top, width: Math.max(1, width - 2 * left), height: Math.max(1, bottom - top)};
}
function windowArea() {
  const header = document.querySelector('[data-admin-window-boundary="top"]')?.getBoundingClientRect();
  const dock = document.querySelector('aside[aria-label="Минимизирани прозорци"]')?.getBoundingClientRect();
  return calculateFloatingArea(window.innerWidth,window.innerHeight,header?.bottom??0,dock?.top??window.innerHeight);
}
function updateFloatingWindows() {
  document.querySelectorAll<HTMLDialogElement>("dialog.admin-floating[open]").forEach(dialog => {
    dialog.dispatchEvent(new Event("admin-floating-viewport-resize"));
  });
}
function styles() {
  if (document.getElementById("admin-floating-styles")) return;
  const style = document.createElement("style");
  style.id = "admin-floating-styles";
  style.textContent = `
    dialog.admin-floating:not([open]){display:none!important}
    dialog.admin-floating[open]{position:fixed;inset:auto;margin:0;box-sizing:border-box;
      max-width:none;max-height:none;overflow:auto;background:white;color:#12334d;
      border:1px solid #aebfce;border-radius:12px;box-shadow:0 12px 40px #102f5140}
    .admin-floating-toolbar{display:flex;align-items:center;gap:6px;position:sticky;top:0;
      z-index:2;background:#123d60;color:white;padding:7px 10px;cursor:move;
      touch-action:none;user-select:none;border-radius:10px 10px 0 0}
    .admin-floating-toolbar span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:650}
    .admin-floating-toolbar button,.admin-floating-dock button{font:inherit;cursor:pointer;
      border:1px solid #9fb6c8;border-radius:6px;padding:4px 10px}
    .admin-floating-toolbar button{background:#fff;color:#123d60}
    dialog[data-admin-window-scroll="true"][open]{display:flex;flex-direction:column;overflow:hidden;padding:0}
    dialog[data-admin-window-scroll="true"] > .admin-floating-toolbar{
      flex:0 0 auto;width:100%!important;margin:0!important;box-sizing:border-box;border-radius:10px 10px 0 0}
    dialog[data-admin-window-scroll="true"] > .admin-window-content{
      flex:1 1 auto;min-height:0;overflow:auto}
    dialog.admin-floating[data-admin-window-scroll="true"][open]{
      display:flex!important;flex-direction:column;overflow:hidden;padding:0!important}
    dialog.admin-floating[data-admin-window-scroll="true"] > .admin-floating-toolbar{
      position:relative;top:auto;flex-shrink:0}
    dialog.admin-floating[data-admin-window-scroll="true"] > .admin-window-content{
      min-width:0;box-sizing:border-box;overflow:auto;overscroll-behavior:contain}
    dialog.admin-floating > .admin-window-form-content{
      padding:clamp(12px,2vw,24px)}
    .admin-floating-toolbar button:hover,.admin-floating-toolbar button:focus-visible{
      background:#c71926!important;color:white!important;border-color:#c71926!important}
    .admin-floating-edge{position:absolute;z-index:3;touch-action:none}
    .admin-floating-dock{position:fixed;bottom:8px;left:8px;right:8px;display:flex;
      flex-wrap:wrap;gap:6px;z-index:9999;pointer-events:none}
    .admin-floating-dock button{pointer-events:auto;background:#123d60;color:white}
  `;
  document.head.append(style);
  window.addEventListener("resize", updateFloatingWindows);
  const boundaries = document.querySelectorAll('[data-admin-window-boundary="top"], aside[aria-label="Минимизирани прозорци"]');
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(updateFloatingWindows);
    boundaries.forEach(node => observer.observe(node));
  }
}
function centerFloatingWindow(dialog:HTMLDialogElement){
  const area=windowArea();
  const width=Math.max(1,Math.min(800,area.width));
  const height=Math.max(1,area.height*0.8);
  Object.assign(dialog.style,{
    left:area.left+(area.width-width)/2+"px",
    top:area.top+(area.height-height)/2+"px",
    width:width+"px",height:height+"px"
  });
}
const floatingStackV1=new WeakMap<HTMLDialogElement,()=>void>();
function cascadeFloatingWindow(dialog:HTMLDialogElement){
  const count=[...document.querySelectorAll<HTMLDialogElement>("dialog.admin-floating[open]")]
    .filter(d=>d!==dialog&&getComputedStyle(d).display!=="none"&&d.getClientRects().length>0).length;
  if(!count)return;
  const r=dialog.getBoundingClientRect();
  const area=windowArea();
  const maxX=Math.max(area.left,area.left+area.width-r.width);
  const maxY=Math.max(area.top,area.top+area.height-r.height);
  const shift=28*(1+(count-1)%5);
  dialog.style.left=Math.max(area.left,Math.min(maxX,r.left+shift))+"px";
  dialog.style.top=Math.max(area.top,Math.min(maxY,r.top+shift))+"px";
}
export function openFloatingDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  styles();
  // A request can have only one active preview or reply window.
  const requestId=dialog.dataset.rentalWindowId;
  if(requestId){
    const existing=[...document.querySelectorAll<HTMLDialogElement>("dialog.admin-floating[open]")]
      .find(node=>node!==dialog&&node.dataset.rentalWindowId===requestId);
    if(existing){floatingStackV1.get(existing)?.();return;}
  }
  dialog.style.right="auto";dialog.style.bottom="auto";dialog.style.margin="0";
  dialog.style.maxWidth="none";dialog.style.maxHeight="none";
  if (installed.has(dialog)) {
    const activate=floatingStackV1.get(dialog);
    if(activate)activate();
    else {if(!dialog.open)dialog.show();dialog.style.zIndex=String(++top);}
    return;
  }
  installed.add(dialog);
  dialog.classList.add("admin-floating");
  const title = dialog.getAttribute("aria-label") ||
    (dialog.getAttribute("aria-labelledby") && document.getElementById(dialog.getAttribute("aria-labelledby")!)?.textContent) ||
    dialog.querySelector("h2,h1")?.textContent || "Администрация";
  const bar = document.createElement("div");
  bar.className = "admin-floating-toolbar";
  const text = document.createElement("span");
  text.textContent = title;
  bar.append(text);
  dialog.prepend(bar);
  const control = (label: string, caption: string, action: () => void) => {
    const b = document.createElement("button");
    b.type = "button"; b.title = label; b.setAttribute("aria-label", label);
    b.textContent = caption; b.onclick = action; bar.append(b); return b;
  };
  let saved: {left:number;top:number;width:number;height:number} | null = null;
  let parked: {left:number;top:number;width:number;height:number} | null = null;
  const trigger={windowKey:dialog.dataset.adminWindowId??""};
  let recordId: string | null = null;
  const place = (x:number,y:number,w:number,h:number) => {
    const area=windowArea();
    const width=Math.min(Math.max(280,w),area.width);
    const height=Math.min(Math.max(180,h),area.height);
    Object.assign(dialog.style,{left:Math.max(area.left,Math.min(x,area.left+area.width-width))+"px",
      top:Math.max(area.top,Math.min(y,area.top+area.height-height))+"px",width:width+"px",height:height+"px"});
  };
  const rect=()=>dialog.getBoundingClientRect();
  const fillArea=()=>{const a=windowArea();place(a.left,a.top,a.width,a.height);};
  let maximized=false;
  const restore=()=>{
    if(maximized)fillArea();
    else if(parked)place(parked.left,parked.top,parked.width,parked.height);
    parked=null;
    if(recordId){removeWindow(recordId);recordId=null;}
    dialog.style.display="";
    dialog!.style.zIndex=String(++top);
    maximize.textContent=maximized?"▣":"□";
  };
  const minimize=control("Минимизирай","─",()=>{
    const r=rect();parked={left:r.left,top:r.top,width:r.width,height:r.height};
    recordId=saveWindow(dialog!,title,trigger,()=>{if(!dialog?.isConnected)return false;restore();return true;});
    dialog.style.setProperty("display","none","important");
  });
  if(!trigger.windowKey){minimize.disabled=true;minimize.title="Възстановяването не е налично за този прозорец";}
  const maximize=control("Максимизирай или възстанови","□",()=>{
    if(maximized&&saved){const s=saved;saved=null;place(s.left,s.top,s.width,s.height);maximized=false;maximize.textContent="□";}
    else {const r=rect();saved={left:r.left,top:r.top,width:r.width,height:r.height};
      fillArea();maximized=true;maximize.textContent="▣";}
  });
  control("Затвори","×",()=>{if(dialog.dispatchEvent(new Event("cancel",{cancelable:true})))dialog.close();});
  function drag(element:HTMLElement,edge:string) {
    element.addEventListener("pointerdown",e=>{
      if(e.button!==0 || (edge==="move" && (e.target as Element).closest("button"))) return;
      if(maximized)return;
      e.preventDefault();
      const r=rect(), sx=e.clientX,sy=e.clientY;
      dialog!.style.zIndex=String(++top);
      element.setPointerCapture(e.pointerId);
      const move=(ev:PointerEvent)=>{
        const dx=ev.clientX-sx,dy=ev.clientY-sy;
        if(edge==="move"){place(r.left+dx,r.top+dy,r.width,r.height);return;}
        const x=edge.includes("w")?Math.min(r.right-280,r.left+dx):r.left;
        const y=edge.includes("n")?Math.min(r.bottom-180,r.top+dy):r.top;
        const w=edge.includes("w")?r.right-x:edge.includes("e")?r.width+dx:r.width;
        const h=edge.includes("n")?r.bottom-y:edge.includes("s")?r.height+dy:r.height;
        place(x,y,w,h);
      };
      const end=()=>{element.removeEventListener("pointermove",move);element.removeEventListener("pointerup",end);element.removeEventListener("pointercancel",end);};
      element.addEventListener("pointermove",move);element.addEventListener("pointerup",end);element.addEventListener("pointercancel",end);
    });
  }
  drag(bar,"move");
  const edges:Record<string,string>={
    n:"top:0;left:12px;right:12px;height:5px",s:"bottom:0;left:12px;right:12px;height:5px",
    w:"left:0;top:12px;bottom:12px;width:5px",e:"right:0;top:12px;bottom:12px;width:5px",
    nw:"top:0;left:0;width:12px;height:12px",ne:"top:0;right:0;width:12px;height:12px",
    sw:"bottom:0;left:0;width:12px;height:12px",se:"bottom:0;right:0;width:12px;height:12px"
  };
  for(const [edge,css] of Object.entries(edges)){
    const handle=document.createElement("div");handle.className="admin-floating-edge";
    handle.style.cssText=css+";cursor:"+edge+"-resize";
    if(edge==="se"){
      handle.setAttribute("data-resize-grip","true");
      handle.title="Разтегли прозореца";
      Object.assign(handle.style,{
        width:"20px",height:"20px",zIndex:"5",
        background:"repeating-linear-gradient(135deg, transparent 0px, transparent 3px, #557894 3px, #557894 5px, transparent 5px, transparent 7px)",
        clipPath:"polygon(100% 0, 100% 100%, 0 100%)"
      });
      handle.addEventListener("pointerenter",()=>{handle.style.opacity="0.75";});
      handle.addEventListener("pointerleave",()=>{handle.style.opacity="1";});
    }
    dialog.append(handle);drag(handle,edge);
  }
  const stackNode=dialog;
  floatingStackV1.set(stackNode,()=>{
    if(recordId){restore();}
    else {
      if(!stackNode.open){stackNode.show();centerFloatingWindow(stackNode);cascadeFloatingWindow(stackNode);}
      stackNode.style.zIndex=String(++top);
    }
  });
  dialog.addEventListener("pointerdown",()=>{dialog!.style.zIndex=String(++top);},true);
  dialog.addEventListener("admin-floating-viewport-resize",()=>{
    if(dialog.style.display==="none")return;
    if(maximized)fillArea();
    else {const r=rect();place(r.left,r.top,r.width,r.height);}
  });
  dialog.addEventListener("close",()=>{if(recordId){removeWindow(recordId);recordId=null;}dialog.style.display="";saved=null;parked=null;maximized=false;maximize.textContent="□";});
  dialog.show();
  // data-full-width-toolbar
  const padding=window.getComputedStyle(dialog);
  const pl=parseFloat(padding.paddingLeft)||0,pr=parseFloat(padding.paddingRight)||0;
  const pt=parseFloat(padding.paddingTop)||0;
  Object.assign(bar.style,{
    gridColumn:"1 / -1",alignSelf:"stretch",justifySelf:"stretch",boxSizing:"border-box",
    flex:"0 0 auto",width:"calc(100% + "+(pl+pr)+"px)",
    marginLeft:-pl+"px",marginRight:-pr+"px",marginTop:-pt+"px"
  });
  centerFloatingWindow(dialog); cascadeFloatingWindow(dialog);
  
  dialog!.style.zIndex=String(++top);
  const pending=pendingWindow();
  if(pending&&trigger.windowKey&&pending.windowKey===trigger.windowKey){
    setPendingWindow(null);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(!dialog?.isConnected)return;
      restoreFields(dialog,pending);
      removeWindow(pending.id);
    }));
  }

}
