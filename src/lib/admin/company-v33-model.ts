import {parseCompany,type CompanySettings} from "./dossier-model.ts";
export type CompanyV33=CompanySettings&{eik:string;vatNumber:string;representative:string;logoBase64:string|null};
export function parseCompanyV33(raw:unknown):CompanyV33|null{
  const basic=parseCompany(raw);
  if(!basic||!raw||typeof raw!=="object")return null;
  const v=raw as Record<string,unknown>;
  if(typeof v.eik!=="string"||typeof v.vatNumber!=="string"||typeof v.representative!=="string")return null;
  const logo=v.logoBase64;
  if(logo!==null&&(typeof logo!=="string"||logo.length>240000||logo.length<16||logo.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(logo)))return null;
  return {...basic,eik:v.eik,vatNumber:v.vatNumber,representative:v.representative,logoBase64:logo};
}
export function validCompanyIdentifiers(eik:string,vat:string):boolean{
  return (eik===""||/^(?:[0-9]{9}|[0-9]{13})$/.test(eik))&&(vat===""||/^BG(?:[0-9]{9}|[0-9]{10})$/.test(vat));
}
