export const HOME_BLOCKS=["rentals","sales","featured","services","about"] as const;
export type HomeBlock=typeof HOME_BLOCKS[number];
export function homeSectionOrder(content:unknown):HomeBlock[]{
 const order=(content as {sectionOrder?:unknown}|null)?.sectionOrder;
 return Array.isArray(order)&&order.length===HOME_BLOCKS.length&&new Set(order).size===HOME_BLOCKS.length&&
  order.every(k=>HOME_BLOCKS.includes(k as HomeBlock)) ? order as HomeBlock[] : [...HOME_BLOCKS];
}
