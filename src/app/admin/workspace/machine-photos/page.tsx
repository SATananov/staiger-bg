import Link from "next/link";
import { requireMachineAccess, machineAllowed } from "@/app/admin/staff/machine-access-check";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { CataloguePhotoPreview } from "../machines/catalogue-photo-preview";
import { ImageUploadControl } from "../machines/image-upload-control";
import { MachinePurpose } from "../machines/machine-purpose";
import ui from "./photos.module.css";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export default async function CatalogPhotos({searchParams}:{searchParams:Promise<{q?:string;machine?:string;page?:string;purposeSaved?:string;purposeError?:string;kind?:string;category?:string;publication?:string;photos?:string;view?:string}>}) {
  const staff = await requireStaffPage("content:draft");
  await requireMachineAccess(staff, "media");
  const canEditPurpose = await machineAllowed(staff, "edit");
  const p = await searchParams;
  const q = (p.q ?? "").trim().slice(0,80).replace(/[^\p{L}\p{N} _-]/gu,"");
  const page = Math.max(1, Math.min(10000, Math.floor(Number(p.page) || 1)));
  const size = 24;
  const view = p.view === "cards" ? "cards" : "table";
  const kind = p.kind === "sale" || p.kind === "rental" ? p.kind : "";
  const category = p.category && uuid.test(p.category) ? p.category : "";
  const publication = ["draft","published","archived"].includes(p.publication ?? "") ? p.publication! : "";
  const photos = p.photos === "with" || p.photos === "without" ? p.photos : "";
  const {data:categories,error:categoryError} = await staff.client.from("categories")
    .select("id,slug,category_translations(locale,name)").is("deleted_at",null).order("sort_order").limit(500);
  let query = staff.client.from("machines")
    .select("id,catalog_number,model,row_version,publication_status,photos:machine_media(media_id),offers:listings(kind)",{count:"exact"})
    .is("deleted_at",null).is("photos.deleted_at",null)
    .is("offers.deleted_at",null).neq("offers.publication_status","archived")
    .order("catalog_number").order("id").range((page-1)*size,page*size-1);
  if(q) query = query.or(`catalog_number.ilike.%${q}%,model.ilike.%${q}%`);
  if(category) query = query.eq("category_id",category);
  if(publication) query = query.eq("publication_status",publication);
  if(kind) query = query.eq("offers.kind",kind).not("offers","is",null);
  if(photos === "with") query = query.not("photos","is",null);
  if(photos === "without") query = query.is("photos",null);
  const {data:rows,error,count} = await query;
  const ids = (rows ?? []).map(r=>r.id as string);
  const [titles, media, offers] = ids.length ? await Promise.all([
    staff.client.from("machine_translations").select("machine_id,title").eq("locale","bg-BG").in("machine_id",ids),
    staff.client.from("machine_media").select("machine_id,media_id,is_main,sort_order").in("machine_id",ids).is("deleted_at",null).order("is_main",{ascending:false}).order("sort_order").limit(1000),
    staff.client.from("listings").select("machine_id,kind,publication_status").in("machine_id",ids).is("deleted_at",null)
  ]) : [{data:[]},{data:[]},{data:[]}];
  const titleMap = new Map((titles.data ?? []).map(r=>[r.machine_id,r.title]));
  const photoMap = new Map<string,string>();
  for(const r of media.data ?? []) if(!photoMap.has(r.machine_id)) photoMap.set(r.machine_id,r.media_id);
  const offerMap = new Map<string,string[]>();
  for(const r of offers.data ?? []) {
    if(r.publication_status === "archived") continue;
    const kinds=offerMap.get(r.machine_id) ?? []; kinds.push(r.kind); offerMap.set(r.machine_id,kinds);
  }
  const id = p.machine && uuid.test(p.machine) ? p.machine : "";
  const selected = id ? await staff.client.from("machines").select("id,catalog_number,model,row_version,publication_status").eq("id",id).is("deleted_at",null).maybeSingle() : {data:null,error:null};
  const item = selected.data;
  const selectedOffers = item ? await staff.client.from("listings").select("kind,publication_status").eq("machine_id",item.id).is("deleted_at",null) : {data:[],error:null};
  const canManage = canEditPurpose && staff.roles.some(r=>r==="owner"||r==="admin");
  const href = (n:number, machine?:string, layout=view) => {
    const params=new URLSearchParams(); params.set("view",layout); if(q) params.set("q",q); if(kind) params.set("kind",kind); if(category) params.set("category",category); if(publication) params.set("publication",publication); if(photos) params.set("photos",photos); if(n>1) params.set("page",String(n)); if(machine) params.set("machine",machine);
    return "/admin/workspace/machine-photos"+(params.size?"?"+params.toString():"");
  };
  return <AdminFrame signedIn staff={staff}>
    <div className={ui.workspace}>
      <header className={ui.header}><div><p className={ui.eyebrow}>КАТАЛОГ · МЕДИИ</p><h1>Галерии на машините</h1>
        <p>Изберете досие, за да управлявате снимките и предназначението на офертите.</p></div>
        <Link className={ui.outline} href="/admin/workspace/machines">Всички досиета</Link>
      </header>
      <form className={ui.search} method="get">
        <input type="hidden" name="view" value={view}/>
        <label>Търсене по номер или модел<input name="q" defaultValue={q} maxLength={80} placeholder="Например M09-404-S"/></label>
        <label>Предназначение<select name="kind" defaultValue={kind}>
          <option value="">Всички</option><option value="sale">Продажба</option><option value="rental">Наем</option>
        </select></label>
        <label>Категория<select name="category" defaultValue={category}>
          <option value="">Всички категории</option>
          {(categories ?? []).map(c=><option key={c.id} value={c.id}>{c.category_translations?.find((t:{locale:string;name:string})=>t.locale==="bg-BG")?.name ?? c.slug}</option>)}
        </select></label>
        <label>Публикация<select name="publication" defaultValue={publication}>
          <option value="">Всички</option><option value="draft">Чернова</option>
          <option value="published">Публикувана</option><option value="archived">Архивирана</option>
        </select></label>
        <label>Снимки<select name="photos" defaultValue={photos}>
          <option value="">Всички</option><option value="with">Със снимки</option><option value="without">Без снимки</option>
        </select></label>
        <button type="submit" className={ui.outline}>Филтрирай</button>
        {(q||kind||category||publication||photos) && <Link className={ui.outline} href="/admin/workspace/machine-photos">Изчисти</Link>}
        {categoryError && <p role="alert">Категориите не са достъпни.</p>}
      </form>
      {item && <section className={ui.selected}>
        <h2>{item.catalog_number} · {item.model || "Избрано досие"}</h2>
        <div className={ui.actions}><Link className={ui.outline} href={`/admin/workspace/machines/${item.id}?tab=gallery`}>Отвори галерията</Link>
        <Link className={ui.outline} href={href(page)}>Затвори избора</Link></div>
        {selectedOffers.error ? <p role="alert">Офертите не са достъпни.</p> : canManage &&
          <MachinePurpose machineId={item.id} version={Number(item.row_version)} listings={selectedOffers.data ?? []}
            owner={staff.roles.includes("owner")} saved={p.purposeSaved==="1"} error={p.purposeError}/>}
        {item.publication_status==="draft" ? <div><h3>Качи снимки</h3><ImageUploadControl machineId={item.id}/></div> :
          <p>За снимки по публикувано досие използвайте разрешения процес за редакция в досието.</p>}
        <p>Новите оферти остават чернови до одобрение и публикуване. Публичната галерия се споделя от офертите за същото досие.</p>
      </section>}
      {selected && "error" in selected && selected.error && <p role="alert">Досието не е достъпно.</p>}
      <div className={styles.catalogueResultsBar}>
        <p><strong>{count ?? "—"}</strong> досиета и снимки</p>
        <nav className={styles.viewToggle} aria-label="Изглед на галериите">
          <Link href={href(page,id||undefined,"table")} aria-current={view==="table"?"page":undefined}>Таблица</Link>
          <Link href={href(page,id||undefined,"cards")} aria-current={view==="cards"?"page":undefined}>Карти</Link>
        </nav>
      </div>
      {error ? <p role="alert">Списъкът не е достъпен.</p> : !rows?.length ? <p>Няма намерени досиета.</p> :
        view==="table" ? <div className={styles.tableWrap} tabIndex={0} role="region" aria-label="Таблица с галерии">
        <table className={styles.table}>
          <thead><tr><th>Снимка</th><th>Машина</th><th>Предназначение</th><th>Публикация</th><th>Действие</th></tr></thead>
          <tbody>{rows.map(row=><tr key={row.id}>
            <td>{photoMap.has(row.id)?<span className={styles.catalogueThumbCell}><CataloguePhotoPreview compact src={`/api/admin/media/${photoMap.get(row.id)}/preview?machineId=${row.id}&variant=thumbnail`} alt={titleMap.get(row.id)||row.model||row.catalog_number}/></span>:"—"}</td>
            <td><div className={ui.body}><strong>{row.catalog_number}</strong><span>{titleMap.get(row.id)||row.model||"Без заглавие"}</span></div></td>
            <td><div className={ui.tags}>{(offerMap.get(row.id)??[]).includes("sale")&&<span>Продажба</span>}{(offerMap.get(row.id)??[]).includes("rental")&&<span>Наем</span>}{!(offerMap.get(row.id)??[]).length&&"Без оферта"}</div></td>
            <td>{{draft:"Чернова",published:"Публикувана",archived:"Архивирана"}[row.publication_status as "draft"|"published"|"archived"]??row.publication_status}</td>
            <td><Link className={styles.tableAction} href={href(page,row.id)}>Управлявай</Link></td>
          </tr>)}</tbody>
        </table>
      </div> : <div className={ui.cards}>{rows.map(row=>{
          const photo=photoMap.get(row.id);
          const kinds=offerMap.get(row.id) ?? [];
          return <article className={ui.card} key={row.id}>
            <div className={ui.photo}>{photo ? <CataloguePhotoPreview src={`/api/admin/media/${photo}/preview?machineId=${row.id}&variant=thumbnail`} alt={titleMap.get(row.id) || row.model || row.catalog_number}/> : <span>Няма снимка за преглед</span>}</div>
            <div className={ui.body}><small>{row.catalog_number}</small><h3>{titleMap.get(row.id) || row.model || "Без заглавие"}</h3>
            <div className={ui.tags}>{kinds.includes("sale") && <span>Продажба</span>}{kinds.includes("rental") && <span>Наем</span>}{!kinds.length && <span>Без оферта</span>}</div>
            <Link className={ui.outline} href={href(page,row.id)} aria-current={id===row.id?"true":undefined}>Управлявай</Link></div>
          </article>;
        })}</div>}
      <nav className={ui.actions} aria-label="Страници">
        {page>1 && <Link className={ui.outline} href={href(page-1)}>Предишна</Link>}
        <span>Страница {page}</span>
        {count !== null && count !== undefined && page*size<count && <Link className={ui.outline} href={href(page+1)}>Следваща</Link>}
      </nav>
    </div>
  </AdminFrame>;
}
