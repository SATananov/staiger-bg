/** Resolve the most specific visible section for a page or its detail route. */
export function activeNavigationPath(pathname:string,paths:readonly string[]):string|undefined {
 const current=pathname.split(/[?#]/,1)[0].replace(/\/$/,"")||"/";
 return paths.filter(path=>current===path||(path!=="/admin"&&current.startsWith(path+"/")))
  .sort((a,b)=>b.length-a.length)[0];
}

const shortBg:Record<string,string>={
 "Клиентски оферти и договори":"Оферти и договори",
 "Наличност и календар":"Календар",

 "Системна администрация":"Система"
};
export function shortNavigationLabel(label:string,locale:string,translate:(s:string)=>string):string {
 return locale==="bg"?(shortBg[label]??label):translate(label);
}
