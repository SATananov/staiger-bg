export const QUOTE_PATH="/admin/workspace/client-quotes";
export const QUOTE_UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const QUOTE_LANGUAGES=["bg-BG","en-GB","el-GR","sr-Latn-RS"] as const;
export type QuoteTerms={prepared_name?:string;lessor_signer?:string;lessee_signer?:string;period?:string;start?:string;end?:string;included_hours?:string;deposit?:string;operator?:string;operator_unit?:string;operator_rate?:string;operator_quantity?:string;operator_total?:string;quantity:string;rate:string;currency:string;unit:string;transport:string;vat:string;valid_until:string;notes:string;net?:string;total?:string|null};
export type ClientQuote={id:string;number:string;state:"draft"|"final";version:number;created_at:string;
 snapshot:{language:string;prepared_name?:string;lessor_representative?:string;lessee_representative?:string;customer:{name:string;legal_name?:string;country:string;address:string;city:string;postal_code:string;registration:string;vat:string;email:string};
 company:{name:string;address:string;email:string;phone:string;eik:string;vat:string;logo:string|null};
 machine:{title:string;code:string;kind:string;model?:string|null;manufacturer?:string|null;catalog_number?:string|null}};terms:QuoteTerms};
export function parseQuote(raw:unknown):ClientQuote|null{
 if(!raw||typeof raw!=="object")return null;
 const q=raw as ClientQuote;
 if(!QUOTE_UUID.test(q.id??"")||!["draft","final"].includes(q.state)||!Number.isSafeInteger(q.version)
   ||typeof q.number!=="string"||!q.snapshot?.customer||!q.snapshot?.company||!q.snapshot?.machine||!q.terms)return null;
 return q;
}
export function quoteTerms(form:FormData):QuoteTerms|null{
 const get=(k:string)=>String(form.get(k)??"").trim();
 const t={prepared_name:get("prepared_name"),lessor_signer:get("lessor_signer"),lessee_signer:get("lessee_signer"),
 period:get("period"),start:get("start"),end:get("end"),included_hours:get("included_hours"),deposit:get("deposit"),operator:get("operator")||"by_agreement",operator_unit:get("operator_unit"),operator_rate:get("operator_rate"),operator_quantity:get("operator_quantity"),quantity:get("quantity"),rate:get("rate"),currency:get("currency").toUpperCase(),unit:get("unit"),
 transport:get("transport"),vat:get("vat"),valid_until:get("valid_until"),notes:get("notes")};
 if(!/^\d{1,6}(\.\d{1,3})?$/.test(t.quantity)||Number(t.quantity)<=0||
 !/^\d{1,10}(\.\d{1,2})?$/.test(t.rate)||!/^\d{1,10}(\.\d{1,2})?$/.test(t.transport)||
 !/^(\d{1,10}(\.\d{1,2})?)?$/.test(t.vat)||!/^[A-Z]{3}$/.test(t.currency)||
 t.prepared_name.length>160||t.lessor_signer.length>160||t.lessee_signer.length>160||
 !["","hour","half_shift","day","week","month","custom"].includes(t.period)||
 !["included","without","separate","by_agreement"].includes(t.operator)||
 (t.operator==="separate"&&(!["hour","day","fixed"].includes(t.operator_unit)||!/^\d{1,10}(\.\d{1,2})?$/.test(t.operator_rate)||!/^\d{1,6}(\.\d{1,3})?$/.test(t.operator_quantity)||Number(t.operator_quantity)<=0))||
 !/^(\d{1,5}(\.\d{1,2})?)?$/.test(t.included_hours)||!/^(\d{1,10}(\.\d{1,2})?)?$/.test(t.deposit)||
 [t.start,t.end].some(v=>v!==""&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))||
 t.unit.length>80||t.notes.length>4000||!/^\d{4}-\d{2}-\d{2}$/.test(t.valid_until))return null;
 return t;
}
