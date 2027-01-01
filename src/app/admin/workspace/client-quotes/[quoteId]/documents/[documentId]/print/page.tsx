import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {documentPreviewLanguage} from "@/lib/admin/document-preview-language";
import {RentalPrintDocument} from "./render-document";
export default async function PrintDocument({params,searchParams}:{params:Promise<{quoteId:string;documentId:string}>;searchParams:Promise<{lang?:string}>}){
 const language=documentPreviewLanguage((await searchParams).lang,await getAdminLocale());
 return <RentalPrintDocument params={params} language={language}/>;
}
