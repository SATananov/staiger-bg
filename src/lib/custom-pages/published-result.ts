export class PublishedPageUnavailable extends Error {
 constructor(){super("Published page temporarily unavailable");this.name="PublishedPageUnavailable";}
}
export async function publishedResult<T>(response:Pick<Response,"ok"|"json">,valid:(value:unknown)=>value is T):Promise<T|null>{
 if(!response.ok)throw new PublishedPageUnavailable();
 let data:unknown;
 try{data=await response.json();}catch{throw new PublishedPageUnavailable();}
 if(data===null)return null;
 if(!valid(data))throw new PublishedPageUnavailable();
 return data;
}
