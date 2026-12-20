export type TransportEnquiry={pickup:string;delivery:string;load:string;weight:string;dimensions:string;date:string};
export type TransportLabels=Record<keyof TransportEnquiry,string>;
export const transportFields:(keyof TransportEnquiry)[]=["pickup","delivery","load","weight","dimensions","date"];
export function transportMailto(email:string,subject:string,labels:TransportLabels,values:TransportEnquiry, distanceInfo=""):string{
 const body=[...transportFields.map(key=>labels[key]+": "+values[key].trim()),...(distanceInfo?[distanceInfo]:[])].join("\n");
 return "mailto:"+email+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
}
