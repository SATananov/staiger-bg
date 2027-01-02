"use client";
import {usePathname} from "next/navigation";
import type {ReactNode} from "react";
export function PublicBusinessNavigation({children}:{children:ReactNode}){
 const path=usePathname();
 return /^\/(bg|en|el|sr)\/?$/.test(path)?null:<>{children}</>;
}
