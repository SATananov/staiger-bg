// Match PostgreSQL numeric rounding on the nonnegative values accepted by the form.
export function estimateQuoteTax(quantity:string,rate:string,transport:string,mode:string,custom:string){
 if(!/^\d{1,6}(\.\d{1,3})?$/.test(quantity)||!/^\d{1,10}(\.\d{1,2})?$/.test(rate)||!/^\d{1,10}(\.\d{1,2})?$/.test(transport))return null;
 const scaled=(s:string,n:number)=>{const [a,b=""]=s.split(".");return BigInt(a)*BigInt(10)**BigInt(n)+BigInt(b.padEnd(n,"0"));};
 const q=scaled(quantity,3);if(q===BigInt(0))return null;
 const net=(q*scaled(rate,2)+BigInt(500))/BigInt(1000)+scaled(transport,2);
 const decimal=(n:bigint)=>(n/BigInt(100)).toString()+"."+(n%BigInt(100)).toString().padStart(2,"0");
 let pct:bigint|null=null;
 if(mode==="bg_standard")pct=BigInt(2000);
 else if(["reverse_charge","exempt","zero"].includes(mode))pct=BigInt(0);
 else if(mode==="custom"&&/^(?:[0-9]{1,2}|100)(?:\.[0-9]{1,2})?$/.test(custom)&&Number(custom)<=100)pct=scaled(custom,2);
 const vat=pct===null?null:(net*pct+BigInt(5000))/BigInt(10000);
 return {net:decimal(net),vat:vat===null?null:decimal(vat),total:vat===null?null:decimal(net+vat)};
}

// datetime-local values are wall-clock times. A started billing unit is charged in full.
export function rentalBillableUnits(period:string,start:string,end:string):number|null{
 if(period!=="hour"&&period!=="day")return null;
 const pattern=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
 if(!pattern.test(start)||!pattern.test(end))return null;
 const from=Date.parse(start+"Z"),to=Date.parse(end+"Z");
 if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)return null;
 return Math.ceil((to-from)/(period==="hour"?3600000:86400000));
}
