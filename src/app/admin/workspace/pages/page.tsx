import Link from "next/link";
import {requireStaffPage} from "@/lib/admin/access";
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {pageSlugs} from "@/lib/site-content/model";
import {pageNames} from "@/lib/site-content/defaults";
import {pageLabels} from "@/lib/site-content/admin-labels";
import {AdminFrame,adminStyles as styles} from "../../admin-ui";

export default async function Pages() {
 const staff=await requireStaffPage("content:draft");
 const locale=await getAdminLocale(), t=pageLabels(locale);
 return <AdminFrame signedIn staff={staff}><h1>{t.pages}</h1><p>{t.description}</p>
  <div className={styles.dossierGrid}>{pageSlugs.map(slug=><section className={styles.section} key={slug}>
   <h2>{pageNames[locale][slug]}</h2><Link className={styles.secondary} href={"/admin/workspace/pages/"+slug}>{t.edit}</Link>
  </section>)}</div>
 </AdminFrame>;
}
