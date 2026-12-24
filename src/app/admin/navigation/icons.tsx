import type {ReactNode} from "react";

const paths:Record<string,ReactNode>={
 dashboard:<><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="3" y="14" width="8" height="7" rx="1.5"/><rect x="14" y="11" width="7" height="10" rx="1.5"/></>,
 calendar:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h3m-3 3h7"/></>,
 inbox:<><path d="M4 5h16l2 11v4H2v-4L4 5Zm-2 11h6l2 3h4l2-3h6"/></>,
 machine:<><path d="M3 16h18v4H3zM6 16l2-6h5l4 6M10 10l2-5h5l3 5m-3-5 2-2 3 2"/></>,
 rental:<><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-6"/></>,
 sales:<><path d="m3 12 9-9h8v8l-9 10-8-9Z"/><circle cx="16" cy="7" r="1.5"/></>,
 document:<><path d="M6 3h8l5 5v13H6zM14 3v6h5M9 13h7m-7 4h7"/></>,
 people:<><circle cx="9" cy="8" r="3"/><path d="M3 21v-2a6 6 0 0 1 12 0v2m1-16a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2"/></>,
 service:<><path d="M14 6a5 5 0 0 0-6 7l-5 5a2 2 0 0 0 3 3l5-5a5 5 0 0 0 7-6l-4 3-3-3 3-4Z"/></>,
 truck:<><path d="M2 5h13v12H2zM15 10h4l3 4v3h-7"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/></>,
 image:<><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="2"/><path d="m4 18 5-5 3 3 4-5 5 7"/></>,
 globe:<><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18Z"/></>,
 archive:<><rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v12h14V9m-10 4h6"/></>,
 settings:<><circle cx="12" cy="12" r="3"/><path d="m10 3-1 3-3 1-3 3 2 2-1 4 3 2 3 3 2-2 4 1 2-3 3-3-2-2 1-4-3-2-3-3Z"/></>,
 mail:<><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></>,
 search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
 star:<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>,
 chevron:<path d="m9 6 6 6-6 6"/>,
 collapse:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m7-12-3 4 3 4"/></>,
 close:<path d="m6 6 12 12M18 6 6 18"/>,
 folder:<path d="M3 6h7l2 3h9v11H3z"/>
};
export function NavIcon({name,filled=false}:{name:string;filled?:boolean}){
 return <svg data-icon={name} viewBox="0 0 24 24" width="20" height="20" fill={filled?"currentColor":"none"} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]??paths.folder}</svg>;
}
export function navIconFor(path:string){
 if(path==="/admin")return "dashboard";
 if(path.includes("availability"))return "calendar";
 if(path.includes("email"))return "mail";
 if(path.includes("request")||path.includes("inquiries"))return "inbox";
 if(path.includes("client-quotes")||path.includes("documents")||path.includes("register"))return "document";
 if(path.includes("customers")||path.includes("staff"))return "people";
 if(path.includes("sales"))return "sales";
 if(path.includes("rentals"))return "rental";
 if(path.includes("machine-drafts"))return "document";
 if(path.includes("machines")||path.includes("categories"))return "machine";
 if(path.includes("services"))return "service";
 if(path.includes("transport")||path.includes("projects"))return "truck";
 if(path.includes("media"))return "image";
 if(path.includes("legacy")||path.includes("audit"))return "archive";
 if(path.includes("settings"))return "settings";
 if(path.includes("pages")||path.includes("translations"))return "globe";
 return "folder";
}

