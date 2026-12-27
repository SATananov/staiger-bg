"use client";
import {openFloatingDialog} from "@/lib/admin/floating-dialog";
import {confirmAction} from "@/lib/admin/confirm-action";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { MAX_EDITOR_PNG_BYTES, maskPoint, paintMask, pushMaskHistory, validEditorDimensions, type MaskBrush, type MaskPoint } from "@/services/media/studio-mask-edit";
import type { StudioPreset } from "@/services/media/studio-preview-settings";
import styles from "./studio.module.css";

type Props = { sourceUrl:string; requestBody:string; token:string; aiMode:string; editedMask?:string; preset:StudioPreset; onClose:()=>void; onApply:(encoded:string|null)=>void };
type Session = { width:number; height:number; original:ImageData; baseline:Uint8ClampedArray; mask:Uint8ClampedArray; undo:Uint8ClampedArray[]; redo:Uint8ClampedArray[] };
type View = "result" | "original" | "mask" | "overlay";
const backgrounds:Record<StudioPreset,string>={A_pure_white:"#fff",D_light_gray:"#ebedef",B_premium_studio:"linear-gradient(#f9fafc,#dbe1e8)",C_industrial_blue:"linear-gradient(#e0ebf3,#8ba2b5)"};
async function loadImage(url:string):Promise<HTMLImageElement>{const img=new Image();img.src=url;await img.decode();return img;}
function pixels(image:HTMLImageElement,width:number,height:number):ImageData {
  const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw new Error("canvas");
  if(image.naturalWidth!==width||image.naturalHeight!==height)throw new Error("dimensions");
  ctx.drawImage(image,0,0);return ctx.getImageData(0,0,width,height);
}
function decodeMask(image:HTMLImageElement,width:number,height:number):Uint8ClampedArray {
  const rgba=pixels(image,width,height).data;const out=new Uint8ClampedArray(width*height);
  for(let i=0;i<out.length;i++)out[i]=rgba[i*4]!;return out;
}
function draw(canvas:HTMLCanvasElement,s:Session,view:View){
  const ctx=canvas.getContext("2d");if(!ctx)return;
  if(canvas.width!==s.width)canvas.width=s.width;if(canvas.height!==s.height)canvas.height=s.height;
  const image=ctx.createImageData(s.width,s.height);const dst=image.data,src=s.original.data;
  for(let i=0,j=0;i<s.mask.length;i++,j+=4){const a=s.mask[i]!;
    if(view==="mask"){dst[j]=dst[j+1]=dst[j+2]=a;dst[j+3]=255;}
    else if(view==="overlay"){const k=(255-a)/255*.55;dst[j]=src[j]!*(1-k)+255*k;dst[j+1]=src[j+1]!*(1-k);dst[j+2]=src[j+2]!*(1-k);dst[j+3]=255;}
    else{dst[j]=src[j]!;dst[j+1]=src[j+1]!;dst[j+2]=src[j+2]!;dst[j+3]=view==="original"?255:a;}
  }ctx.putImageData(image,0,0);
}
function encodeMask(s:Session):string|null {
  if(s.mask.every((a,i)=>a===s.baseline[i]))return null;
  const canvas=document.createElement("canvas");canvas.width=s.width;canvas.height=s.height;
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("canvas");
  const img=ctx.createImageData(s.width,s.height);
  for(let i=0,j=0;i<s.mask.length;i++,j+=4){img.data[j]=img.data[j+1]=img.data[j+2]=s.mask[i]!;img.data[j+3]=255;}
  ctx.putImageData(img,0,0);const url=canvas.toDataURL("image/png");const base64=url.split(",")[1];
  if(!base64||base64.length>Math.ceil(MAX_EDITOR_PNG_BYTES/3)*4)throw new Error("size");return base64;
}
export function MaskEditor(props:Props){
  const {sourceUrl,requestBody,token,aiMode,editedMask}=props;
  const dialog=useRef<HTMLDialogElement>(null), canvas=useRef<HTMLCanvasElement>(null), viewport=useRef<HTMLDivElement>(null), cursor=useRef<HTMLSpanElement>(null);
  const session=useRef<Session|null>(null), drag=useRef<{id:number;point:MaskPoint;pan:boolean;cx:number;cy:number}|null>(null);
  const dirty=useRef(false); const frame=useRef<number|null>(null);
  const [ready,setReady]=useState(false),[error,setError]=useState("");
  const [brush,setBrush]=useState<MaskBrush>({tool:"restore",size:15,strength:100,softness:15});
  const [view,setView]=useState<View>("result"),[pan,setPan]=useState(false),[zoom,setZoom]=useState(1);
  const [history,setHistory]=useState({undo:0,redo:0});
  const [dimensions,setDimensions]=useState({width:1,height:1});
  useEffect(()=>{const d=dialog.current;if(d&&!d.open)openFloatingDialog(d);return()=>{if(d?.open)d.close();};},[]);
  useEffect(()=>{
    const controller=new AbortController();let disposed=false;let url="";
    async function init(){try{
      const res=await fetch("/api/admin/media-studio/studio-preview",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-Studio-Editor":"read"},body:requestBody,signal:controller.signal});
      if(!res.ok)throw new Error(res.status===409?"expired":res.status===422?"size":"request");
      if(res.headers.get("X-Studio-Mask-Token")!==token||res.headers.get("X-Studio-AI-Mode")!==aiMode||res.headers.get("Content-Type")?.split(";")[0]!=="image/png")throw new Error("identity");
      url=URL.createObjectURL(await res.blob());const [maskImage,source]=await Promise.all([loadImage(url),loadImage(sourceUrl)]);
      const width=maskImage.naturalWidth,height=maskImage.naturalHeight;
      if(!validEditorDimensions(width,height))throw new Error("size");
      const original=pixels(source,width,height),baseline=decodeMask(maskImage,width,height);
      const mask=editedMask?decodeMask(await loadImage(`data:image/png;base64,${editedMask}`),width,height):baseline.slice();
      if(disposed)return;session.current={width,height,original,baseline,mask,undo:[],redo:[]};
      if(canvas.current)draw(canvas.current,session.current,"result");setDimensions({width,height});setReady(true);
    }catch(e){if(!disposed)setError(e instanceof Error&&e.message==="expired"?"AI маската е изтекла. Затворете редактора и създайте нов преглед.":e instanceof Error&&e.message==="size"?"Редакторът поддържа до 4 милиона пиксела. AI прегледът остава достъпен.":"Маската или оригиналът не могат да бъдат заредени в редактора.");}finally{if(url)URL.revokeObjectURL(url);}}
    void init();return()=>{disposed=true;controller.abort();if(url)URL.revokeObjectURL(url);if(frame.current!==null)cancelAnimationFrame(frame.current);frame.current=null;session.current=null;};
  },[sourceUrl,requestBody,token,aiMode,editedMask]);
  function updateHistory(s:Session){setHistory({undo:s.undo.length,redo:s.redo.length});dirty.current=true;}
  function repaint(next:View=view){const s=session.current,c=canvas.current;if(s&&c)draw(c,s,next);}
  function schedulePaint(){if(frame.current!==null)return;frame.current=requestAnimationFrame(()=>{frame.current=null;repaint();});}
  async function close(){if(!dirty.current||await confirmAction("Да отхвърлите ли непотвърдените корекции?"))props.onClose();}
  function showCursor(e:PointerEvent<HTMLCanvasElement>){const ring=cursor.current,s=session.current;if(!ring||!s)return;
    if(pan||view==="original"){ring.style.display="none";return;}
    const rect=e.currentTarget.getBoundingClientRect();const diameter=brush.size*rect.width/s.width;
    ring.style.display="block";ring.style.left=`${e.clientX}px`;ring.style.top=`${e.clientY}px`;ring.style.width=`${diameter}px`;ring.style.height=`${diameter}px`;ring.style.borderColor=brush.tool==="restore"?"#15803d":"#d71920";
  }
  function hideCursor(){if(cursor.current)cursor.current.style.display="none";}
  function start(e:PointerEvent<HTMLCanvasElement>){const s=session.current;if(!s||e.button!==0||drag.current)return;
    showCursor(e);e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    const point=maskPoint(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect(),s.width,s.height);
    drag.current={id:e.pointerId,point,pan:pan||view==="original",cx:e.clientX,cy:e.clientY};
    if(drag.current.pan)return;pushMaskHistory(s.undo,s.mask);s.redo=[];paintMask(s.mask,s.width,s.height,point,point,brush);updateHistory(s);schedulePaint();
  }
  function move(e:PointerEvent<HTMLCanvasElement>){showCursor(e);const d=drag.current,s=session.current;if(!d||!s||d.id!==e.pointerId)return;
    if(d.pan){if(viewport.current){viewport.current.scrollLeft-=e.clientX-d.cx;viewport.current.scrollTop-=e.clientY-d.cy;}d.cx=e.clientX;d.cy=e.clientY;return;}
    const point=maskPoint(e.clientX,e.clientY,e.currentTarget.getBoundingClientRect(),s.width,s.height);paintMask(s.mask,s.width,s.height,d.point,point,brush);d.point=point;schedulePaint();
  }
  function end(e:PointerEvent<HTMLCanvasElement>){if(drag.current?.id!==e.pointerId)return;drag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);repaint();}
  function changeView(next:View){if(frame.current!==null){cancelAnimationFrame(frame.current);frame.current=null;}hideCursor();setView(next);repaint(next);}
  function undo(redo=false){const s=session.current;if(!s||drag.current)return;const from=redo?s.redo:s.undo,to=redo?s.undo:s.redo;const previous=from.pop();if(!previous)return;pushMaskHistory(to,s.mask);s.mask=previous;updateHistory(s);repaint();}
  function reset(){const s=session.current;if(!s||drag.current)return;pushMaskHistory(s.undo,s.mask);s.redo=[];s.mask=s.baseline.slice();updateHistory(s);repaint();}
  function apply(){const s=session.current;if(!s||drag.current)return;try{props.onApply(encodeMask(s));}catch{setError("Корекцията е прекалено голяма или не може да бъде подготвена. Оригиналът е запазен.");}}
  return <dialog data-admin-window-scroll="true" ref={dialog} className={styles.maskDialog} aria-label="Ръчна корекция на AI маската" onCancel={e=>{e.preventDefault();close();}}>
   <div className="admin-window-content admin-window-form-content">
    <header className={styles.maskHeader}><div><h2>Ръчна корекция на AI маската</h2><p>Само оригинални пиксели · временен преглед</p></div><button type="button" className={styles.secondary} onClick={close}>Затвори</button></header>
    {error&&<p role="alert" className={styles.error}>{error}</p>}{!ready&&!error&&<p role="status">Зарежда се оригиналната AI маска…</p>}
    <div className={styles.maskTools}>
      <button type="button" className={brush.tool==="restore"&&!pan?styles.primary:styles.secondary} aria-pressed={brush.tool==="restore"&&!pan} disabled={!ready} onClick={()=>{setBrush(b=>({...b,tool:"restore"}));setPan(false);if(view==="original")changeView("overlay");}}>Възстанови</button>
      <button type="button" className={brush.tool==="remove"&&!pan?styles.primary:styles.secondary} aria-pressed={brush.tool==="remove"&&!pan} disabled={!ready} onClick={()=>{setBrush(b=>({...b,tool:"remove"}));setPan(false);if(view==="original")changeView("overlay");}}>Премахни</button>
      <button type="button" className={pan?styles.primary:styles.secondary} aria-pressed={pan} disabled={!ready} onClick={()=>setPan(p=>!p)}>Премести</button>
      <button type="button" className={styles.secondary} disabled={!history.undo} onClick={()=>undo()}>Отмени</button><button type="button" className={styles.secondary} disabled={!history.redo} onClick={()=>undo(true)}>Повтори</button>
      <button type="button" className={styles.secondary} disabled={!ready} onClick={reset}>Нулирай AI маската</button>
    </div>
    <div className={styles.maskSliders}>
      <label>Размер: {brush.size} px<input disabled={!ready} type="range" min={1} max={100} value={brush.size} onChange={e=>setBrush(b=>({...b,size:Number(e.target.value)}))}/></label>
      <label>Сила: {brush.strength}%<input disabled={!ready} type="range" min={10} max={100} step={5} value={brush.strength} onChange={e=>setBrush(b=>({...b,strength:Number(e.target.value)}))}/></label>
      <label>Мекота: {brush.softness}%<input disabled={!ready} type="range" min={0} max={100} step={5} value={brush.softness} onChange={e=>setBrush(b=>({...b,softness:Number(e.target.value)}))}/></label>
      <label>Увеличение: {Math.round(zoom*100)}%<input disabled={!ready} type="range" min={1} max={6} step={.25} value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label>
    </div>
    <div className={styles.maskTools} role="group" aria-label="Изглед">{([['result','Студиен'],['original','Оригинал'],['mask','Маска'],['overlay','Червен фон']] as const).map(([v,label])=><button key={v} type="button" disabled={!ready} aria-pressed={view===v} className={view===v?styles.primary:styles.secondary} onClick={()=>changeView(v)}>{label}</button>)}</div>
    <div ref={viewport} className={styles.maskViewport} hidden={!ready}><canvas ref={canvas} className={styles.maskCanvas} aria-label="Платно за корекция на маската" style={{width:`${zoom*100}%`,aspectRatio:`${dimensions.width}/${dimensions.height}`,background:backgrounds[props.preset],cursor:pan||view==="original"?"grab":"crosshair"}} onPointerEnter={showCursor} onPointerLeave={hideCursor} onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}/><span ref={cursor} aria-hidden="true" className={styles.maskBrushCursor}/></div>
    <p className={styles.hint}>Червеният изглед показва премахнатите пиксели. Студийният изглед тук е локален, без лого и сянка; „Приложи“ създава точен сървърен преглед. Корекциите не се записват в хранилището.</p>
    <footer className={styles.maskTools}><button type="button" className={styles.primary} disabled={!ready} onClick={apply}>Приложи към прегледа</button><button type="button" className={styles.secondary} onClick={close}>Откажи</button></footer>
    </div>
  </dialog>;
}
