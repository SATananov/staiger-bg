import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {QUOTE_PATH} from "@/lib/admin/client-quote";
import {AdminFrame,Feedback} from "@/app/admin/admin-ui";
import {QuoteList, type QuoteListRow} from "./quote-list";
import ui from "./quote-list.module.css";

export default async function Quotes(){
 const staff=await requireStaffPage("customers:manage");
 const locale=await getAdminLocale();
 const {data,error}=await staff.client.rpc("admin_client_quote_list_workspace");
 if (error) console.error("QUOTE_LIST_RPC_ERROR", error);
 return <AdminFrame signedIn staff={staff}>
  <main className={ui.page}>
   <header className={ui.header}>
    <div><h1>{({bg:"Клиентски оферти",en:"Customer quotations",el:"Προσφορές πελατών",sr:"Ponude klijentima"} as const)[locale]}</h1>
    <p>{({bg:"Преглед и управление на клиентските оферти.",en:"Review and manage customer quotations.",el:"Προβολή και διαχείριση προσφορών.",sr:"Pregled i upravljanje ponudama."} as const)[locale]}</p></div>
    <Link className={ui.primary} href={QUOTE_PATH+"/new"}>{({bg:"Нова клиентска оферта",en:"New quotation",el:"Νέα προσφορά",sr:"Nova ponuda"} as const)[locale]}</Link>
   </header>
   {error?<Feedback>{({bg:"Списъкът временно не е достъпен. Проверете миграцията.",en:"List unavailable. Check the migration.",el:"Η λίστα δεν είναι διαθέσιμη.",sr:"Lista nije dostupna."} as const)[locale]}</Feedback>
    :<QuoteList rows={(Array.isArray(data)?data:[]) as QuoteListRow[]} locale={locale}/>}
  </main>
 </AdminFrame>;
}
