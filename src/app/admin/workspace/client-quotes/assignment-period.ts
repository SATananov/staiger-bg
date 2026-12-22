export type Period={start:string;end:string};
export type PeriodRow=Period & {role:string;id:string};
const pattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
// Treat the quotation's local date and time as wall time.
export function minuteValue(value:string):number{
 if(!pattern.test(value))return NaN;
 const n=Date.parse(value+"Z");
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,16)===value?n:NaN;
}
export function validPeriod(p:Period):boolean{
 return Number.isFinite(minuteValue(p.start))&&minuteValue(p.end)>minuteValue(p.start);
}
export function splitPeriod(p:Period):[Period,Period]|null{
 if(!validPeriod(p))return null;
 const a=minuteValue(p.start),b=minuteValue(p.end);
 const mid=a+Math.floor((b-a)/120000)*60000;
 if(mid<=a||mid>=b)return null;
 const value=new Date(mid).toISOString().slice(0,16);
 return [{start:p.start,end:value},{start:value,end:p.end}];
}
export function periodIssue(rows:PeriodRow[],rental:Period):"missing"|"range"|"overlap"|null{
 const operators=rows.filter(r=>r.role==="operator");
 for(const r of operators){
  if(!validPeriod(r))return "missing";
  if(validPeriod(rental)&&(minuteValue(r.start)<minuteValue(rental.start)||minuteValue(r.end)>minuteValue(rental.end)))return "range";
 }
 for(let i=0;i<operators.length;i++)for(let j=i+1;j<operators.length;j++){
  const a=operators[i],b=operators[j];
  if(a.id&&a.id===b.id&&minuteValue(a.start)<minuteValue(b.end)&&minuteValue(b.start)<minuteValue(a.end))return "overlap";
 }
 return null;
}
