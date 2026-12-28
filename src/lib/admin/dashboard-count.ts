export type CountState={kind:"loading"}|{kind:"unavailable"}|{kind:"ready";count:number};
export function parseDashboardCount(value:unknown):CountState {
 const n=value&&typeof value==="object"?(value as Record<string,unknown>).count:undefined;
 return typeof n==="number"&&Number.isSafeInteger(n)&&n>=0?{kind:"ready",count:n}:{kind:"unavailable"};
}
