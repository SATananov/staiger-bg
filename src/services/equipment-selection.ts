import type { Locale } from "../config/locales";
import type { Machine, MachineImage, MachineSpecification } from "../types/equipment";

export const compareLimit = 4;
export const favoriteLimit = 50;
export const selectionKey = (locale: Locale) => "staiger:equipment-selection:v1:" + locale;
export type SelectionItem = Pick<Machine,"id"|"kind"|"categoryId"|"title"|"specifications"> & { image?: MachineImage };
export type SelectionState = { favorites: SelectionItem[]; compare: SelectionItem[] };
export type SelectionList = keyof SelectionState;
export type SelectionResult = "added"|"removed"|"full"|"scope";
const empty = (): SelectionState => ({favorites:[],compare:[]});
const record = (v: unknown): v is Record<string,unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const segment = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9_-]{1,120}$/i.test(v);
const nonempty = (v: unknown, max: number): v is string => typeof v === "string" && !!v.trim() && v.length <= max;
const uuid = "[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}";
const cloudMedia = new RegExp("^/api/public-catalog-media/("+uuid+")/("+uuid+")$","i");
const legacyMedia = /^\/api\/legacy-catalog-image\/[a-f0-9]{64}$/i;
const variants = new Set(["legacy","main","original","thumbnail","branded","studio"]);
function approvedImage(v: unknown, id: string, title: string): MachineImage|undefined {
  if (!record(v) || v.demo || typeof v.src !== "string") return;
  const match=cloudMedia.exec(v.src);
  if (!(match && match[1].toLowerCase()===id.toLowerCase()) && !legacyMedia.test(v.src)) return;
  const variant = typeof v.variant==="string" && variants.has(v.variant) ? v.variant as MachineImage["variant"] : undefined;
  return {src:v.src,alt:title,variant};
}
function cleanItem(v: unknown): SelectionItem|null {
  if (!record(v) || !segment(v.id) || !segment(v.categoryId) ||
      (v.kind!=="sales"&&v.kind!=="rentals") || !nonempty(v.title,500) || !Array.isArray(v.specifications)) return null;
  const specifications: MachineSpecification[]=[];
  for(const s of v.specifications.slice(0,200)){
    if(!record(s)||!nonempty(s.key,200)||!nonempty(s.label,500)) continue;
    if(s.unit!=null && (typeof s.unit!=="string"||s.unit.length>60)) continue;
    if(s.value!==null && !(typeof s.value==="number"&&Number.isFinite(s.value)) && !(typeof s.value==="string"&&s.value.length<=500)) continue;
    specifications.push({key:s.key,label:s.label,value:s.value as MachineSpecification["value"],unit:typeof s.unit==="string"?s.unit:undefined});
  }
  return {id:v.id,kind:v.kind,categoryId:v.categoryId,title:v.title,specifications,image:approvedImage(v.image,v.id,v.title)};
}
export function equipmentItem(machine: Machine, images=machine.images): SelectionItem|null {
  if(machine.isDemonstration) return null;
  const image=images.map(i=>approvedImage(i,machine.id,machine.title)).find(Boolean);
  return cleanItem({...machine,image});
}
export const selectionIdentity = (item: SelectionItem) => item.kind+":"+item.id;
export const sameSelectionScope = (a: SelectionItem,b: SelectionItem) => a.kind===b.kind&&a.categoryId===b.categoryId;
export const equipmentPath = (item: SelectionItem) => item.kind==="sales"?"/sales/"+item.id:"/rentals/specifications/"+item.id;
export function parseEquipmentSelection(raw: string|null): SelectionState {
  if(!raw || raw.length>4_000_000) return empty();
  try {
    const v: unknown=JSON.parse(raw);
    if(!record(v)) return empty();
    const read=(list: unknown,limit:number,scoped:boolean)=>{
      const result: SelectionItem[]=[];
      if(Array.isArray(list)) for(const entry of list.slice(0,100)){
        const item=cleanItem(entry);
        if(!item||result.some(i=>selectionIdentity(i)===selectionIdentity(item))||(scoped&&result.length&&!sameSelectionScope(result[0],item))) continue;
        result.push(item);
        if(result.length>=limit) break;
      }
      return result;
    };
    return {favorites:read(v.favorites,favoriteLimit,false),compare:read(v.compare,compareLimit,true)};
  } catch {return empty();}
}
export function toggleEquipment(state: SelectionState,list: SelectionList,item: SelectionItem): {state:SelectionState;result:SelectionResult} {
  const current=state[list],id=selectionIdentity(item);
  if(current.some(i=>selectionIdentity(i)===id)) return {state:{...state,[list]:current.filter(i=>selectionIdentity(i)!==id)},result:"removed"};
  if(list==="compare"&&current.length&&!sameSelectionScope(current[0],item)) return {state,result:"scope"};
  if(current.length>=(list==="compare"?compareLimit:favoriteLimit)) return {state,result:"full"};
  return {state:{...state,[list]:[...current,item]},result:"added"};
}
type Value=MachineSpecification["value"];
export type ComparisonRow={key:string;label:string;unit:string;values:Value[];different:boolean};
function known(v: Value): boolean { return v!==null&&String(v).trim()!==""; }
// Compare only identical specification keys AND units. Never convert or infer missing data.
export function comparisonRows(items: readonly SelectionItem[], differencesOnly=false): ComparisonRow[] {
  const rows=new Map<string,ComparisonRow>();
  const normalized=(v:Value)=>known(v)?String(v).trim():null;
  items.forEach((item,index)=>{
    const seen=new Set<string>(),conflicts=new Set<string>();
    for(const spec of item.specifications){
      if(!known(spec.value)) continue;
      const unit=spec.unit?.trim()??"",key=JSON.stringify([spec.key,unit]);
      let row=rows.get(key);
      if(!row){row={key,label:spec.label,unit,values:items.map(()=>null),different:false};rows.set(key,row);}
      if(seen.has(key)&&normalized(row.values[index])!==normalized(spec.value)) conflicts.add(key);
      else if(!seen.has(key)) row.values[index]=spec.value;
      seen.add(key);
    }
    for(const key of conflicts) rows.get(key)!.values[index]=null;
  });
  return [...rows.values()].filter(row=>row.values.some(known)).map(row=>({...row,different:row.values.some(v=>normalized(v)!==normalized(row.values[0]))})).filter(row=>!differencesOnly||row.different);
}
