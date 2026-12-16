/** Browser/server shared editor limits. Coordinates are normalized to the oriented source pixel grid. */
export const MAX_EDITOR_PIXELS = 4_000_000;
export const MAX_EDITOR_PNG_BYTES = 6 * 1024 * 1024;
export const MAX_EDITOR_JSON_BYTES = 8 * 1024 * 1024 + 4096;
export const MAX_EDITOR_HISTORY_BYTES = 24 * 1024 * 1024;
export type MaskBrush = { tool: "restore" | "remove"; size: number; strength: number; softness: number };
export type MaskPoint = { x: number; y: number };
export function validEditorDimensions(width: number, height: number): boolean {
  return Number.isInteger(width) && Number.isInteger(height) && width > 0 && height > 0 && width * height <= MAX_EDITOR_PIXELS;
}
export function maskPoint(clientX: number, clientY: number, rect: {left:number;top:number;width:number;height:number}, width: number, height: number): MaskPoint {
  return {x: Math.max(0, Math.min(width - 1, (clientX - rect.left) * width / rect.width)), y: Math.max(0, Math.min(height - 1, (clientY - rect.top) * height / rect.height))};
}
/** Paint a continuous capsule, with feathered edge. Only alpha is changed, never RGB. */
export function paintMask(mask: Uint8ClampedArray, width: number, height: number, from: MaskPoint, to: MaskPoint, brush: MaskBrush): void {
  const radius = Math.max(.5, brush.size / 2);
  const inner = radius * (1 - brush.softness / 100);
  const strength = brush.strength / 100;
  const dx = to.x - from.x, dy = to.y - from.y, length2 = dx * dx + dy * dy;
  const left = Math.max(0, Math.floor(Math.min(from.x,to.x)-radius)), right = Math.min(width-1, Math.ceil(Math.max(from.x,to.x)+radius));
  const top = Math.max(0, Math.floor(Math.min(from.y,to.y)-radius)), bottom = Math.min(height-1, Math.ceil(Math.max(from.y,to.y)+radius));
  for (let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
    const t = length2 ? Math.max(0,Math.min(1,((x-from.x)*dx+(y-from.y)*dy)/length2)) : 0;
    const distance = Math.hypot(x-from.x-t*dx,y-from.y-t*dy);
    if(distance>radius) continue;
    const weight = strength * (distance <= inner || radius === inner ? 1 : (radius-distance)/(radius-inner));
    const i=y*width+x; const old=mask[i]!;
    mask[i]=Math.round(old+((brush.tool === "restore" ? 255 : 0)-old)*weight);
  }
}
export function pushMaskHistory(history: Uint8ClampedArray[], mask: Uint8ClampedArray): void {
  history.push(mask.slice());
  while(history.length > 30 || history.length * mask.byteLength > MAX_EDITOR_HISTORY_BYTES) history.shift();
}
