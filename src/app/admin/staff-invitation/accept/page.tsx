import Link from "next/link";
import {acceptStaffInvitation} from "../actions";
import {AdminFrame,adminStyles as styles} from "../../admin-ui";
import {redirect} from "next/navigation";
export const dynamic="force-dynamic";
export const metadata={referrer:"no-referrer" as const,robots:{index:false,follow:false}};
export default async function AcceptPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const params=await searchParams;
 const code=typeof params.code==="string"?params.code:"";
 if(!/^[a-f0-9]{64}$/.test(code))redirect("/admin/login?invalid=1");
 return <AdminFrame><section className={styles.card}>
  <h1>Приемане на служебна покана</h1>
  <p className={styles.muted}>Влезте с адреса, за който е издадена поканата, и със съществуващата си парола.</p>
  {params.error&&<p role="alert">Входът или поканата не са потвърдени. Проверете данните или поискайте нова покана.</p>}
  <p className={styles.muted}>Ако още нямате известна парола, задайте я чрез потвърждение по имейл. След това отворете отново тази покана и влезте с новата парола.</p>
  <p><Link className={styles.secondary} href="/admin/password/forgot">Нямам парола — възстановяване по имейл</Link></p>
  <form action={acceptStaffInvitation} className={styles.form}>
   <input type="hidden" name="code" value={code}/>
   <label className={styles.field}>Имейл<input name="email" type="email" autoComplete="username" required maxLength={254}/></label>
   <label className={styles.field}>Парола<input name="password" type="password" autoComplete="current-password" required maxLength={1024}/></label>
   <button className={styles.button} type="submit">Влез и приеми поканата</button>
  </form>
 </section></AdminFrame>;
}
