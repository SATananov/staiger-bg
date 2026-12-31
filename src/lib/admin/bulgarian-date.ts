export function formatBulgarianDate(value:string):string {
 const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
 return match?match[3]+"."+match[2]+"."+match[1]:value;
}
export function parseBulgarianDate(value:string):string|null {
 const match=/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value.trim());
 if(!match)return null;
 const [,day,month,year]=match;
 const iso=year+"-"+month+"-"+day;
 const date=new Date(iso+"T00:00:00.000Z");
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===iso?iso:null;
}
