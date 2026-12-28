import {referenceSuggestions} from "./customer-reference";
const loaders:Record<string,()=>Promise<{default:unknown}>>={
  AT:()=>import("./postal-countries/AT.json"),
  BE:()=>import("./postal-countries/BE.json"),
  CH:()=>import("./postal-countries/CH.json"),
  CZ:()=>import("./postal-countries/CZ.json"),
  DE:()=>import("./postal-countries/DE.json"),
  ES:()=>import("./postal-countries/ES.json"),
  FR:()=>import("./postal-countries/FR.json"),
  HR:()=>import("./postal-countries/HR.json"),
  HU:()=>import("./postal-countries/HU.json"),
  IT:()=>import("./postal-countries/IT.json"),
  MK:()=>import("./postal-countries/MK.json"),
  PL:()=>import("./postal-countries/PL.json"),
  RO:()=>import("./postal-countries/RO.json"),
  SI:()=>import("./postal-countries/SI.json"),
  SK:()=>import("./postal-countries/SK.json"),
  TR:()=>import("./postal-countries/TR.json"),
  US:()=>import("./postal-countries/US.json"),
};
export async function extendedPostalSuggestions(country:string,city:string,region:string,postal:string){
 const load=loaders[country];
 if(!load)return null;
 const data=(await load()).default as [string,string,string,string][];
 return referenceSuggestions(country,city,region,postal,data);
}
