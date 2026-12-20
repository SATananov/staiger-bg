export type MobileEnquiry = {equipment:string; location:string; issue:string; timing:string};
export type MobileEnquiryLabels = Record<keyof MobileEnquiry,string>;
export function mobileServiceMailto(email:string, subject:string, labels:MobileEnquiryLabels, values:MobileEnquiry):string {
 const keys: (keyof MobileEnquiry)[]=["equipment","location","issue","timing"];
 const body=keys.map(key=>labels[key]+": "+values[key].trim()).join("\n");
 return "mailto:"+email+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
}
