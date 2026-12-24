"use client";
/* eslint-disable @next/next/no-img-element -- Original brand SVG is a local asset. */
import {useRef, type CSSProperties, type PointerEvent, type KeyboardEvent} from "react";

const clamp=(n:number)=>Math.max(0,Math.min(100,Math.round(n)));
export function DraggableLogo({style,x,y,disabled,onMove}:{
  style:CSSProperties;x:number;y:number;disabled:boolean;onMove:(x:number,y:number)=>void
}){
  const drag=useRef<{dx:number;dy:number;pointer:number}|null>(null);
  function down(event:PointerEvent<HTMLButtonElement>){
    if(disabled||event.button!==0)return;
    const rect=event.currentTarget.getBoundingClientRect();
    drag.current={dx:event.clientX-rect.left,dy:event.clientY-rect.top,pointer:event.pointerId};
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
  function move(event:PointerEvent<HTMLButtonElement>){
    const current=drag.current,el=event.currentTarget,parent=el.parentElement;
    if(!current||current.pointer!==event.pointerId||!parent||disabled)return;
    const box=parent.getBoundingClientRect(),logo=el.getBoundingClientRect();
    const availableX=box.width-logo.width,availableY=box.height-logo.height;
    onMove(availableX>0?clamp((event.clientX-box.left-current.dx)/availableX*100):0,
      availableY>0?clamp((event.clientY-box.top-current.dy)/availableY*100):0);
  }
  function end(){drag.current=null}
  function key(event:KeyboardEvent<HTMLButtonElement>){
    if(disabled)return;
    const step=event.shiftKey?5:1;
    const delta:Record<string,[number,number]>={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
    const d=delta[event.key];if(!d)return;
    event.preventDefault();onMove(clamp(x+d[0]),clamp(y+d[1]));
  }
  return <button type="button" disabled={disabled} aria-label="Премести логото със стрелките или чрез плъзгане"
    onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onKeyDown={key}
    style={{...style,position:"absolute",padding:0,border:0,background:"transparent",cursor:"move",touchAction:"none",lineHeight:0,minHeight:0,minWidth:0,height:"auto"}}>
    <img src="/images/brand/logo-vector.svg" alt="" draggable={false} style={{display:"block",width:"100%",height:"auto",pointerEvents:"none"}}/>
  </button>;
}
