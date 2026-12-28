import postalData from "./customer-postal-data.json" with {type:"json"};
import countryData from "./customer-countries.json" with {type:"json"};
type PostalRow = [string,string,string,string];
const rows:Record<string,PostalRow[]> = postalData as unknown as Record<string,PostalRow[]>;
export const referenceCountries = [...countryData].sort((a,b)=>{
  const priority=["BG","GR","RS"];
  const ai=priority.indexOf(a.code),bi=priority.indexOf(b.code);
  return (ai<0?3:ai)-(bi<0?3:bi)||a.label.localeCompare(b.label,"bg");
});
export function referenceCountryFor(value:string) {
  const key=value.trim().toLocaleLowerCase("bg");
  return referenceCountries.find(c=>[c.code,c.label,c.en].some(v=>v.toLocaleLowerCase("bg")===key));
}
export function referenceKey(value:string):string {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase();
}
// Greek and Latin keyboard lookalikes often occur in copied place names.
export function placeKey(country:string,value:string):string {
  const key=referenceKey(value).replace(/ς/g,"σ");
  if(country!=="GR")return key;
  if(["athens","athina","athenai"].includes(key))return "αθηνα";
  const lookalikes:Record<string,string>={a:"α",b:"β",e:"ε",h:"η",i:"ι",k:"κ",m:"μ",n:"ν",o:"ο",p:"ρ",t:"τ",y:"υ",x:"χ",z:"ζ"};
  return key.replace(/[abehikmnoptyxz]/g,c=>lookalikes[c]??c);
}
export function referenceRows(country:string):PostalRow[] {
  return rows[country]??[];
}
// Administrative regions from gov.gr and the Serbian Statistical Office.
const administrativeRegions:Record<string,string[]> = {
  GR:["ΑΝΑΤΟΛΙΚΗ ΜΑΚΕΔΟΝΙΑ ΚΑΙ ΘΡΑΚΗ","ΚΕΝΤΡΙΚΗ ΜΑΚΕΔΟΝΙΑ","ΔΥΤΙΚΗ ΜΑΚΕΔΟΝΙΑ","ΗΠΕΙΡΟΣ","ΘΕΣΣΑΛΙΑ","ΙΟΝΙΑ ΝΗΣΙΑ","ΔΥΤΙΚΗ ΕΛΛΑΔΑ","ΣΤΕΡΕΑ ΕΛΛΑΔΑ","ΑΤΤΙΚΗ","ΠΕΛΟΠΟΝΝΗΣΟΣ","ΒΟΡΕΙΟ ΑΙΓΑΙΟ","ΝΟΤΙΟ ΑΙΓΑΙΟ","ΚΡΗΤΗ"],
  RS:["Београдски регион","Регион Војводине","Регион Шумадије и Западне Србије","Регион Јужне и Источне Србије","Регион Косово и Метохија"],
};
export function postalKey(country:string,value:string):string {
  const key=referenceKey(value);
  return country==="GR"?key.replace(/\s/g,""):key;
}
export function referenceSuggestions(country:string,city:string,region:string,postal:string,provided?:PostalRow[]) {
  const data=provided??referenceRows(country);
  const cityKey=placeKey(country,city),regionKey=referenceKey(region),postalPrefix=postalKey(country,postal);
  const useRegion=!!regionKey&&data.some(r=>!!r[2]&&referenceKey(r[2])===regionKey);
  const regions=administrativeRegions[country]??[...new Set(data.map(r=>r[2]).filter(Boolean))].sort();
  const cities=[...new Set(data.filter(r=>(!useRegion||referenceKey(r[2])===regionKey)
    &&(!cityKey||placeKey(country,r[0]).includes(cityKey)||placeKey(country,r[1]).includes(cityKey))
    &&(!postalPrefix||postalKey(country,r[3]).startsWith(postalPrefix))).map(r=>r[0]))].sort().slice(0,100);
  const postcodes=[...new Set(data.filter(r=>!cityKey?!!postalPrefix&&postalKey(country,r[3]).startsWith(postalPrefix):
    (placeKey(country,r[0])===cityKey||!!r[1]&&placeKey(country,r[1])===cityKey)
    &&(!useRegion||referenceKey(r[2])===regionKey)).map(r=>r[3]))].sort().slice(0,200);
  return {regions,cities,postcodes};
}
