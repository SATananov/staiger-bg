import type { MachineImage } from "../../types/equipment";

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
type Pending={id:string;resolve:(image:MachineImage|null)=>void;reject:(reason:Error)=>void};
let pending:Pending[]=[];
let scheduled=false;

export function readBatchedCover(id:string):Promise<MachineImage|null> {
  if(!uuid.test(id)) return Promise.reject(Error("Invalid listing"));
  return new Promise((resolve,reject)=>{
    pending.push({id,resolve,reject});
    if(!scheduled) {scheduled=true;queueMicrotask(flush);}
  });
}
function flush() {
  const batch=pending; pending=[]; scheduled=false;
  for(let i=0;i<batch.length;i+=48) void send(batch.slice(i,i+48));
}
async function send(batch:Pending[]) {
  try {
    const ids=[...new Set(batch.map(item=>item.id))];
    const response=await fetch("/api/public-catalog-covers",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ids}),cache:"no-store",signal:AbortSignal.timeout(12000)});
    if(!response.ok) throw Error("Batch unavailable");
    const data=await response.json() as {covers?:Record<string,MachineImage|null>};
    if(!data.covers || ids.some(id=>!Object.hasOwn(data.covers!,id))) throw Error("Invalid batch");
    for(const item of batch) item.resolve(data.covers[item.id]);
  } catch {
    for(const item of batch) item.reject(Error("Batch unavailable"));
  }
}
