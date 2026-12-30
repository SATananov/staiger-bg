import Link from "next/link";
import libraryStyles from "./image-picker.module.css";
import {requireStaffPage} from "@/lib/admin/access";
import {hasPermission} from "@/lib/admin/permissions";
import {AdminFrame,adminStyles as styles} from "../../../admin-ui";
import {ImagePicker} from "@/app/admin/workspace/pages/image-library/image-picker";
export default async function ImageLibraryPage(){
 const staff=await requireStaffPage("content:draft");
 return <AdminFrame signedIn staff={staff}>
  <Link className={styles.secondary} href="/admin/workspace/pages">Назад към страниците</Link>
  <header className={libraryStyles.libraryHeading}><h1>Библиотека със снимки</h1></header>
  <p>Пазете варианти за повторно използване в различни страници и блокове. Снимките от проекта са само за избор.</p>
  <ImagePicker standalone canDelete={hasPermission(staff.roles,"content:publish")}/>
 </AdminFrame>;
}
