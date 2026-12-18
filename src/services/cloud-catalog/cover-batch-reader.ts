import { createAnonymousCatalogReader } from "./reader.ts";
 
// Reuse the catalog credential guard without issuing a catalog read.
export function createAnonymousCoverBatchReader(config:{url:string;key:string},fetcher:typeof fetch=fetch) {
  const origin=new URL(config.url);
  if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash) throw Error("Invalid origin");
  createAnonymousCatalogReader(config,fetcher);
  const key=config.key;
  const headers:Record<string,string>={apikey:key,"Content-Type":"application/json",Accept:"application/json"};
  if(!key.startsWith("sb_publishable_")) headers.Authorization="Bearer "+key;
  return async(ids:readonly string[]):Promise<Array<Record<string,unknown>>>=>{
    if(!ids.length||ids.length>48||ids.some(id=>!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))) throw Error("Invalid listings");
    const response=await fetcher(new URL("/rest/v1/rpc/perf04_catalog_covers",origin),{
      method:"POST",headers,body:JSON.stringify({p_listing_ids:ids}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000)
    });
    if(!response.ok) throw Error("Cover batch unavailable");
    const rows:unknown=await response.json();
    if(!Array.isArray(rows)||rows.some(row=>!row||typeof row!=="object"||Array.isArray(row))) throw Error("Invalid cover batch");
    return rows;
  };
}
