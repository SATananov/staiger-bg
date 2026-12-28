import {requireQuoteAccess} from "@/app/admin/staff/quote-access-check";
import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {QUOTE_PATH} from "@/lib/admin/client-quote";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {QuoteDocumentCenter,views,type CenterView,type CenterRow} from "./quote-document-center";
import ui from "./quote-document-center.module.css";

export default async function Center({searchParams}:{searchParams:Promise<{view?:string;q?:string;offset?:string}>}){
 const staff=await requireStaffPage("customers:manage");
 const access=await requireQuoteAccess(staff);
 const [locale,params]=await Promise.all([getAdminLocale(),searchParams]);
 const view:CenterView=views.includes(params.view as CenterView)?params.view as CenterView:"all";
 const search=(params.q??"").trim().slice(0,200);
 const n=Number(params.offset??0);
 const offset=Number.isSafeInteger(n)&&n>=0&&n<=2147483597?n:0;
 const {data,error}=await staff.client.rpc("admin_quote_document_center",{p_view:view,p_search:search,p_offset:offset});
 const result=data as {rows?:CenterRow[];more?:boolean}|null;
 const titles={bg:["Оферти и договори","Общ преглед на офертите и свързаните документи.","Нова оферта"],en:["Quotes and agreements","Quotes and related documents.","New quotation"],el:["Προσφορές και συμβάσεις","Προσφορές και σχετικά έγγραφα.","Νέα προσφορά"],sr:["Ponude i ugovori","Ponude i povezani dokumenti.","Nova ponuda"]}[locale];
 return <AdminFrame signedIn staff={staff}><main className={ui.page}>
  <header className={ui.header}><div><h1>{titles[0]}</h1><p>{titles[1]}</p></div>
   {access.manage&&<Link className={ui.primary} href={QUOTE_PATH+"/new"}>{titles[2]}</Link>}</header>
  {error||!Array.isArray(result?.rows)?<Feedback>{({bg:"Центърът не е достъпен. Проверете миграцията и правата.",en:"Document center unavailable. Check migration and permissions.",el:"Το κέντρο δεν είναι διαθέσιμο.",sr:"Centar nije dostupan."})[locale]}</Feedback>:
   <QuoteDocumentCenter rows={result.rows} more={!!result.more} view={view} search={search} offset={offset} locale={locale}/>}
 </main></AdminFrame>;
}
