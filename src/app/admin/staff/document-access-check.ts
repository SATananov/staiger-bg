import "server-only";
import {redirect} from "next/navigation";
import type {StaffContext} from "@/lib/admin/access";
export async function documentAllowed(staff:StaffContext,key:string) {
 const {data,error}=await staff.client.rpc("staff_v13_document_check",{p_key:"documents."+key});
 return !error&&data===true;
}
export async function requireDocumentAccess(staff:StaffContext,key="read") {
 if(!await documentAllowed(staff,"read") || (key!=="read"&&!await documentAllowed(staff,key))) redirect("/admin/denied");
}
