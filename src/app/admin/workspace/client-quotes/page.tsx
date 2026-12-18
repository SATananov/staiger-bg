import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {quoteUi} from "@/lib/admin/quote-ui";
import {QUOTE_PATH,QUOTE_UUID} from "@/lib/admin/client-quote";
import {AdminFrame,Feedback,adminStyles as styles} from "@/app/admin/admin-ui";

type Row={id:string;number:string;state:string;customer:string;updated_at:string};
export default async function Quotes(){
 const staff=await requireStaffPage("customers:manage");
 const locale=await getAdminLocale();const t=(s:string)=>quoteUi(locale,s);
 const {data,error}=await staff.client.rpc("admin_client_quote_rental",{p_action:"list",p_id:null,p_version:null,p_data:null});
 const rows=(Array.isArray(data)?data:[]) as Row[];
 return <AdminFrame signedIn staff={staff}>
   <div className={styles.staffHeading}><h1>{t("Клиентски оферти")}</h1><Link className={styles.button} href={QUOTE_PATH+"/new"}>{t("Нова клиентска оферта")}</Link></div>
   <p>{t("Последните 100 записани оферти.")}</p>
   {error?<Feedback>{t("Офертите временно не са достъпни.")}</Feedback>:<section className={styles.section}>
    {rows.length===0&&<p>{t("Няма записани оферти.")}</p>}
    {rows.filter(r=>QUOTE_UUID.test(r.id)).map(r=><p key={r.id}><Link href={QUOTE_PATH+"/"+r.id}><strong>OFF-{r.number}</strong></Link> · {r.customer} · {r.state==="final"?t("Завършена"):t("Чернова")}</p>)}
   </section>}
 </AdminFrame>;
}
