export const RENTAL_KINDS=["contract","handover","return","extension","incident","transport","settlement","damage","downtime","replacement","accessories"] as const;
export type RentalKind=typeof RENTAL_KINDS[number];
export const RENTAL_FIELDS=["date","location","contact","meter","fuel","accessories","condition","notes","new_end","incident","route","carrier","clauses","payment","insurance","actual_units","extra_units","amount","replacement","from_time","to_time"] as const;
export type RentalField=typeof RENTAL_FIELDS[number];
export type RentalDocument={id:string;number:string;quote_id:string;kind:RentalKind;state:"draft"|"final";version:number;
 snapshot:{quote:{id:string;number:string;snapshot:import("./client-quote").ClientQuote["snapshot"];terms:import("./client-quote").QuoteTerms}};
 fields:Partial<Record<RentalField,string>>};
export function parseRentalDocument(v:unknown):RentalDocument|null{
 if(!v||typeof v!=="object")return null;
 const d=v as RentalDocument;
 return typeof d.id==="string"&&typeof d.quote_id==="string"&&RENTAL_KINDS.includes(d.kind)&&
  ["draft","final"].includes(d.state)&&Number.isSafeInteger(d.version)&&!!d.snapshot?.quote?.snapshot&&!!d.fields?d:null;
}
export function rentalDocsPath(id:string){return "/admin/workspace/client-quotes/"+id+"/documents";}
