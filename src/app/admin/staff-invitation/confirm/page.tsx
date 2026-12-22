import {confirmStaffInvitation} from "../actions";
import {AdminFrame,adminStyles as styles} from "../../admin-ui";
import {redirect} from "next/navigation";
export const dynamic="force-dynamic";
export const metadata={referrer:"no-referrer" as const,robots:{index:false,follow:false}};
export default async function ConfirmPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=await searchParams;
 const code=typeof params.code==="string"?params.code:"";
 if(!/^[a-f0-9]{64}$/.test(code))redirect("/admin/login?invalid=1");
 return <AdminFrame><section className={styles.card}>
  <h1>Потвърждение на покана</h1>
  <p className={styles.muted}>Продължете, за да потвърдите адреса и да зададете парола.</p>
  <form action={confirmStaffInvitation} className={styles.form}>
   <input type="hidden" name="code" value={code}/>
   <button className={styles.button} type="submit">Потвърди поканата</button>
  </form>
 </section></AdminFrame>;
}
