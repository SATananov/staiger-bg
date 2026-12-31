export function clampPopupLeft(anchor:number,width:number,viewport:number,gutter=8):number {
 return Math.max(gutter,Math.min(anchor,viewport-width-gutter));
}
export function findWindowTrigger(root:ParentNode,key:string):HTMLButtonElement|undefined {
 return [...root.querySelectorAll<HTMLButtonElement>("[data-admin-window-trigger]")].find(button=>
  button.getAttribute("data-admin-window-trigger")===key&&!button.disabled&&button.getClientRects().length>0);
}
