import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame } from "@/app/admin/admin-ui";
import { CataloguePhotoPreview } from "../machines/catalogue-photo-preview";
import { ImageUploadControl } from "../machines/image-upload-control";
import { MachinePurpose } from "../machines/machine-purpose";
import ui from "./photos.module.css";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export default async function CatalogPhotos({searchParams}:{searchParams:Promise<{q?:string;machine?:string;page?:string;purposeSaved?:string;purposeError?:string}>}) {
  const staff = await requireStaffPage("content:draft");
  const p = await searchParams;
  const q = (p.q ?? "").trim().slice(0,80).replace(/[^\p{L}\p{N} _-]/gu,"");
  const page = Math.max(1, Math.min(10000, Math.floor(Number(p.page) || 1)));
  const size = 24;
  let query = staff.client.from("machines").select("id,catalog_number,model,row_version,publication_status",{count:"exact"})
    .is("deleted_at",null).order("catalog_number").range((page-1)*size,page*size-1);
  if(q) query = query.or(`catalog_number.ilike.%${q}%,model.ilike.%${q}%`);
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
  const canManage = staff.roles.some(r=>r==="owner"||r==="admin");
  const href = (n:number, machine?:string) => {
    const params=new URLSearchParams(); if(q) params.set("q",q); if(n>1) params.set("page",String(n)); if(machine) params.set("machine",machine);
    return "/admin/workspace/machine-photos"+(params.size?"?"+params.toString():"");
  };
  return <AdminFrame signedIn staff={staff}>
    <div className={ui.workspace}>
      <header className={ui.header}><div><p className={ui.eyebrow}>КАТАЛОГ · МЕДИИ</p><h1>Снимки на каталога</h1>
        <p>Изберете досие, за да управлявате снимките и предназначението на офертите.</p></div>
        <Link className={ui.outline} href="/admin/workspace/machines">Всички досиета</Link>
      </header>
      <form className={ui.search} method="get">
        <label>Търсене по номер или модел<input name="q" defaultValue={q} maxLength={80} placeholder="Например M09-404-S"/></label>
        <button type="submit">Търси</button>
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
      <div className={ui.resultHeader}><h2>Досие и снимки</h2><span>{count ?? "—"} резултата</span></div>
      {error ? <p role="alert">Списъкът не е достъпен.</p> : !rows?.length ? <p>Няма намерени досиета.</p> :
        <div className={ui.cards}>{rows.map(row=>{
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
