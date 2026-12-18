import {QuoteDocument} from "../../quote-document";
import {notFound} from "next/navigation";
import {requireStaffPage} from "@/lib/admin/access";
import {QUOTE_UUID,parseQuote} from "@/lib/admin/client-quote";

export default async function RentalContract({params}:{params:Promise<{quoteId:string}>}){
 const staff=await requireStaffPage("customers:manage");
 const {quoteId}=await params;if(!QUOTE_UUID.test(quoteId))notFound();
 const {data,error}=await staff.client.rpc("admin_client_quote_rental",{p_action:"read",p_id:quoteId,p_version:null,p_data:null});
 const q=parseQuote(data);
 if(error||!q||q.state!=="final"||q.snapshot.machine.kind!=="rental"||!q.terms.prepared_name||!q.terms.period)notFound();
 return <QuoteDocument quote={q} contract={true}/>;
}
