export function validInternalPath(path:string):boolean{
 if(path.length>200||!/^\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*(?:\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*)*$/.test(path))return false;
 return !["bg","en","el","sr","admin","api","auth","_next"].includes(path.split("/")[1]);
}
export function localizeInternalPath(locale:string,path:string):string{
 return "/"+locale+path;
}
