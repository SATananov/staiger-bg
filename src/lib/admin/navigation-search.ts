import type {AdminNavGroup,AdminNavItem} from "./phase07-navigation.ts";

const aliases:Record<string,string>={
 "/admin/workspace/pages/navigation":"Меню Навигация Menu Navigation",
 "/admin/workspace/pages/holiday":"Holiday Holidays празници",
 "/admin/workspace/pages/image-library":"Галерия Gallery images",
 "/admin/workspace/machine-photos":"Галерия Gallery",
 "/admin/workspace/documents":"Документи Documents"
};
const normalize=(s:string)=>s.toLocaleLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();

export function findAdminNavigation(groups:readonly AdminNavGroup[],query:string,terms:(item:AdminNavItem)=>string=(item)=>item.label) {
 const q=normalize(query);
 if(!q)return [];
 return groups.flatMap(group=>[
  ...group.items.map(item=>({item,group:group.label,child:false})),
  ...(group.searchItems??[]).map(item=>({item,group:group.label,child:true}))
 ]).filter(({item,group})=>normalize([terms(item),group,aliases[item.href]??""].join(" ")).includes(q));
}
