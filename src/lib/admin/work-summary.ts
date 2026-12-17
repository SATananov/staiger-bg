export type WorkSummary={pendingInvites:number|null;openDocuments:number|null};
export function parseWorkSummary(value:unknown):WorkSummary|null {
  if(!value||typeof value!=="object")return null;
  const row=value as Record<string,unknown>;
  function counter(key:string):number|null|undefined {
    const n=row[key];
    return n===null?null:typeof n==="number"&&Number.isSafeInteger(n)&&n>=0?n:undefined;
  }
  const pendingInvites=counter("pendingInvites"),openDocuments=counter("openDocuments");
  if(pendingInvites===undefined||openDocuments===undefined)return null;
  return {pendingInvites,openDocuments};
}
export function summaryCount(summary:WorkSummary):number {
  return (summary.pendingInvites??0)+(summary.openDocuments??0);
}
