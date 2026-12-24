import buttonStyles from "./purpose-buttons.module.css";
import { AdminText } from "@/lib/admin/admin-locale-context";
import { adminStyles as styles } from "@/app/admin/admin-ui";
import { saveMachinePurpose } from "./purpose-actions";

type Listing = { kind: string; publication_status: string; deleted_at?: string | null };
const messages: Record<string, string> = {
  conflict: "Досието е променено. Презаредете страницата и опитайте отново.",
  rights: "За публикувана оферта е необходимо потвърждение от собственик с MFA.",
  blocked: "Проверете потвърждението за архивиране и активните или бъдещите наеми.",
  code: "Кодът на новата обява вече се използва. Проверете кодовете в каталога.",
  failed: "Промяната не е записана. Проверете достъпа и опитайте отново.",
};
export function MachinePurpose({machineId, version, listings, owner, saved, error}: {
  machineId: string; version: number; listings: Listing[]; owner: boolean; saved: boolean; error?: string;
}) {
  const find = (kind: string) => listings.find(l => l.kind === kind && !l.deleted_at);
  const rental = find("rental"), sale = find("sale");
  const enabled = (l?: Listing) => Boolean(l && l.publication_status !== "archived");
  const published = [rental, sale].some(l => l?.publication_status === "published");
  const status = (l?: Listing) => !l ? "Без обява" : l.publication_status === "published" ? "Публикувана"
    : l.publication_status === "archived" ? "Архивирана" : "Чернова";
  return <section className={styles.section}>
    <h2><AdminText text="Предназначение на машината"/></h2>
    <p className={styles.muted}><AdminText text="Изберете едното или и двете. Новите и възстановените обяви остават чернови до одобрение и публикуване."/></p>
    {saved && <p role="status"><AdminText text="Предназначението е записано."/></p>}
    {error && <p role="alert">{messages[error] ?? messages.failed}</p>}
    <form action={saveMachinePurpose} className={styles.form}>
      <input type="hidden" name="machineId" value={machineId}/>
      <input type="hidden" name="rowVersion" value={version}/>
      <div className={styles.grid}>
        {([["rental", "Под наем", rental], ["sale", "За продажба", sale]] as const).map(([kind, label, listing]) => {
          const locked = !owner && listing?.publication_status === "published";
          return <fieldset className={styles.section} key={kind}>
            <label><input type="checkbox" name={kind} defaultChecked={enabled(listing)} disabled={locked}/>
              {" "}<AdminText text={label}/></label>
            {locked && enabled(listing) && <input type="hidden" name={kind} value="on"/>}
            <p className={styles.muted}><AdminText text={status(listing)}/>{locked && <> · <AdminText text="Промяна само от собственик"/></>}</p>
            <a className={`${styles.secondary} ${buttonStyles.offer}`} href={"/admin/workspace/machines/" + machineId + "?tab=" + kind}><AdminText text="Към офертата"/></a>
          </fieldset>;
        })}
      </div>
      {owner && published && <label><input type="checkbox" name="confirmArchive"/>{" "}
        <AdminText text="Потвърждавам архивиране, ако изключа публикувана обява."/></label>}
      <button className={styles.button} type="submit"><AdminText text="Запази предназначението"/></button>
    </form>
  </section>;
}
