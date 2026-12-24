"use client";
export function RentalSamplePrint({label}:{label:string}){
 return <button type="button" onClick={()=>window.print()}>{label}</button>;
}

