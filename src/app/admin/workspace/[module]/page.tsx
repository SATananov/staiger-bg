import {hasPermission} from "@/lib/admin/permissions";
import {inquiriesAllowed} from "@/app/admin/staff/inquiries-access-check";
import Link from "next/link";
import { RentalWorkspace } from "./rental-workspace";
import { OfferMachineCell, OfferRowActions, readOfferPreviews } from "../machines/offer-visual";
import visualStyles from "../machines/offer-visual.module.css";

import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {quoteUi} from "@/lib/admin/quote-ui";
import { notFound } from "next/navigation";
import { requireStaffPage } from "@/lib/admin/access";
import { WORKSPACE_MODULES } from "@/lib/admin/phase07-navigation";
import { AdminFrame, adminStyles as styles } from "../../admin-ui";
import { DataTable, FilterField, SearchField, StatePanel, StatusBadge } from "../../ui/components";
import { machineLabel } from "../machines/labels";

type Search = { q?: string; state?: string; status?: string; publication?: string; classification?: string; create?: string; page?: string };
const pageSize = 24;
type Listing = { id: string; machine_id: string; kind: "sale" | "rental"; listing_code: string; review_status: string; publication_status: string; rental_status: string | null; sale_status: string | null; amount: number | null; currency: string | null; price_mode: string | null; price_unit: string | null; vat_included: boolean | null; updated_at: string };

function pagerHref(page: number, search: Search) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) if (value) params.set(key, value);
  params.set("page", String(page));
  return `?${params}`;
}

async function offerPage(slug: "sales" | "rentals", search: Search) {
  const kind = slug === "sales" ? "sale" : "rental";
  const staff = await requireStaffPage("admin:read");
  const locale=await getAdminLocale();
  const qt=(text:string)=>quoteUi(locale,text);
  const page = Math.max(1, Math.min(10000, Number(search.page) || 1));
  const q = (search.q ?? "").replace(/[,%()]/g, " ").trim().slice(0, 100);
  let ids: string[] | null = null;
  if (q) {
    const [{ data: codes }, { data: texts }, { data: models }] = await Promise.all([
      staff.client.from("listings").select("id").eq("kind", kind).ilike("listing_code", `%${q}%`).limit(500),
      staff.client.from("listing_translations").select("listing_id").eq("locale", "bg-BG").ilike("title", `%${q}%`).limit(500),
      staff.client.from("machines").select("id").ilike("model", `%${q}%`).limit(500),
    ]);
    const modelListings = models?.length
      ? (await staff.client.from("listings").select("id").eq("kind", kind).in("machine_id", models.map(m=>m.id)).limit(500)).data
      : [];
    ids = [...new Set([...(codes ?? []).map((r) => r.id), ...(texts ?? []).map((r) => r.listing_id), ...(modelListings ?? []).map(r=>r.id)])];
    if (!ids.length) return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}><StatePanel state="ready">Няма оферти, отговарящи на търсенето.</StatePanel><Link href={`/admin/workspace/${slug}`}>Изчисти търсенето</Link></AdminFrame>;
  }
  let query = staff.client.from("listings").select("id,machine_id,kind,listing_code,review_status,publication_status,rental_status,sale_status,amount,currency,price_mode,price_unit,vat_included,updated_at", { count: "exact" }).eq("kind", kind).is("deleted_at", null);
  if (ids) query = query.in("id", ids);
  if (search.state) query = query.eq("review_status", search.state);
  if (search.status) query = query.eq(kind === "sale" ? "sale_status" : "rental_status", search.status);
  if (["draft", "published", "archived"].includes(search.publication ?? "")) query = query.eq("publication_status", search.publication!);
  const { data: listings, count, error } = await query.order("updated_at", { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
  const rows = (listings ?? []) as Listing[];
  const machineIds = [...new Set(rows.map((r) => r.machine_id))];
  const listingIds = rows.map((r) => r.id);
  const [{ data: machines }, { data: titles }, { data: translations }] = machineIds.length ? await Promise.all([
    staff.client.from("machines").select("id,catalog_number,model,category_id,manufacturer_id,identity_state,condition").in("id", machineIds),
    staff.client.from("machine_translations").select("machine_id,title").eq("locale", "bg-BG").in("machine_id", machineIds),
    staff.client.from("listing_translations").select("listing_id,title").eq("locale", "bg-BG").in("listing_id", listingIds),
  ]) : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }];
  const machineMap = new Map((machines ?? []).map((m) => [m.id, m]));
  const titleMap = new Map((titles ?? []).map((t) => [t.machine_id, t.title]));
  const listingTitleMap = new Map((translations ?? []).map((t) => [t.listing_id, t.title]));
  const displayRows = rows.map((r) => {
    const machine = machineMap.get(r.machine_id);
    return { ...r, machineTitle: titleMap.get(r.machine_id) ?? machine?.model ?? "Без заглавие", machineModel: machine?.model ?? "Моделът не е посочен", machineCode: machine?.catalog_number ?? "—", title: listingTitleMap.get(r.id) ?? titleMap.get(r.machine_id) ?? machine?.model ?? r.listing_code, status: kind === "sale" ? r.sale_status : r.rental_status };
  });
  const previews=await readOfferPreviews(staff.client,machineIds);
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / pageSize));
  if (kind === "rental") return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <RentalWorkspace rows={displayRows.map(r=>({...r, preview:previews.get(r.machine_id)}))} search={search}
      count={count} page={page} totalPages={totalPages} unavailable={!!error}
      canManage={staff.roles.some(role=>role==="owner"||role==="admin")}/>
  </AdminFrame>;
  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <div className={styles.pageHeading}><div><h1>{kind === "sale" ? "Продажби" : "Под наем"}</h1><p className={styles.muted}>{kind === "sale" ? "Историческите цени не потвърждават текуща оферта." : "Наличността е показана само когато е записана; липсата ѝ означава неизвестно."}</p></div><StatusBadge tone="ready">{count ?? "—"} оферти</StatusBadge></div>
    {staff.roles.some(role=>role==="owner"||role==="admin")&&<p><Link prefetch={false} className={styles.secondary} href="/admin/workspace/client-quotes">{qt("Клиентски оферти")}</Link></p>}
    <section className={`${styles.section} ${visualStyles.section}`}>
      <form method="get" className={styles.moduleFilters}><SearchField id={`${slug}-q`} name="q" label="Търсене по оферта или машина" placeholder="Заглавие, модел или код"/><FilterField id={`${slug}-state`} name="state" label="Преглед" options={[{value:"",label:"Всички статуси"},{value:"draft",label:"Чернова"},{value:"in_review",label:"За преглед"},{value:"approved",label:"Одобрена"},{value:"rejected",label:"Отхвърлена"}]}/><FilterField id={`${slug}-availability`} name="status" label="Наличност" options={[{value:"",label:"Всички"},...(kind==="sale"?["unknown","available","reserved","sold","withdrawn"]:["unknown","available","reserved","rented","unavailable"]).map(v=>({value:v,label:machineLabel(v)}))]}/><FilterField id={`${slug}-publication`} name="publication" label="Публикация" options={[{value:"",label:"Всички"},{value:"draft",label:"Чернова"},{value:"published",label:"Публикувана"},{value:"archived",label:"Архивирана"}]}/><button className={styles.button}>Приложи филтри</button>{(search.q||search.state||search.status||search.publication)&&<Link className={styles.secondary} href={`/admin/workspace/${slug}`}>Изчисти</Link>}</form>
      {error ? <StatePanel state="unavailable">Офертите временно не са достъпни чрез текущите права.</StatePanel> : <DataTable rows={displayRows} getRowKey={(r)=>r.id} caption={kind==="sale"?"Оферти за продажба":"Оферти за наем"} emptyMessage="Няма оферти за избраните критерии." columns={[
        {key:"machine",label:"Машина",render:r=><OfferMachineCell machineId={r.machine_id} title={r.machineTitle} code={r.machineCode} model={r.machineModel} preview={previews.get(r.machine_id)}/>},{key:"offer",label:"Оферта",render:r=><><strong>{r.title}</strong><small>{r.listing_code}</small></>},
        {key:"price",label:"Цена",render:r=>r.amount==null?(r.price_mode==="on_request"?"По запитване":"Не е посочена"):`${Number(r.amount).toLocaleString("bg-BG")} ${r.currency?.trim()??""}${r.price_unit?` / ${r.price_unit}`:""}${r.vat_included===null?"":" · ДДС "+(r.vat_included?"включен":"не е включен")}`},
        {key:"availability",label:"Наличност",render:r=><StatusBadge tone={r.status==="available"?"ready":r.status==="unknown"||!r.status?"planned":"neutral"}>{machineLabel(r.status)}</StatusBadge>},
        {key:"review",label:"Преглед",render:r=>machineLabel(r.review_status)},
        {key:"edit",label:"Действие",render:r=><OfferRowActions machineId={r.machine_id} listingId={r.id} kind={kind} canManage={r.publication_status==="published"&&staff.roles.some(role=>role==="owner"||role==="admin")} editLabel={qt("Редактирай офертата")} quoteLabel={qt("Нова клиентска оферта")}/>},      ]}/>}
      <nav className={styles.pagination} aria-label="Страници"><span>Страница {page} от {totalPages}</span>{page>1&&<Link href={pagerHref(page-1,search)}>Предишна</Link>}{page<totalPages&&<Link href={pagerHref(page+1,search)}>Следваща</Link>}</nav>
    </section>
    <section className={`${styles.section} ${visualStyles.section}`}><h2>Създаване на оферта</h2><p className={styles.muted}>Офертите принадлежат към съществуващо машинно досие. Отворете досието и включете офертата в съответната секция; така не се създава дублирана машина.</p><Link className={styles.secondary} href={`/admin/workspace/machines?create=${kind}`}>Изберете машинно досие за офертата</Link></section>
  </AdminFrame>;
}

async function availabilityPage(search: Search) {
  const staff = await requireStaffPage("admin:read");
  const page = Math.max(1, Number(search.page) || 1);
  let availabilityQuery=staff.client.from("listings").select("id,machine_id,kind,listing_code,rental_status,sale_status,review_status,updated_at", { count: "exact" }).is("deleted_at", null);
  if(search.status==="unknown") availabilityQuery=availabilityQuery.or("and(kind.eq.rental,rental_status.eq.unknown),and(kind.eq.sale,sale_status.eq.unknown)");
  if(search.status==="available") availabilityQuery=availabilityQuery.or("and(kind.eq.rental,rental_status.eq.available),and(kind.eq.sale,sale_status.eq.available)");
  if(search.status==="reserved") availabilityQuery=availabilityQuery.or("and(kind.eq.rental,rental_status.eq.reserved),and(kind.eq.sale,sale_status.eq.reserved)");
  if(search.status==="rented"||search.status==="unavailable") availabilityQuery=availabilityQuery.eq("kind","rental").eq("rental_status",search.status);
  if(search.status==="sold"||search.status==="withdrawn") availabilityQuery=availabilityQuery.eq("kind","sale").eq("sale_status",search.status);
  const { data: listings, count, error } = await availabilityQuery.order("updated_at", { ascending: false }).range((page-1)*pageSize,page*pageSize-1);
  const rows = listings ?? [];
  const ids = [...new Set(rows.map(r=>r.machine_id))];
  const [{data:machines},{data:titles}] = ids.length ? await Promise.all([staff.client.from("machines").select("id,catalog_number,model").in("id",ids),staff.client.from("machine_translations").select("machine_id,title").eq("locale","bg-BG").in("machine_id",ids)]) : [{data:[]},{data:[]}];
  const machineMap = new Map((machines??[]).map(m=>[m.id,m]));const titleMap=new Map((titles??[]).map(t=>[t.machine_id,t.title]));
  const confirmed=rows.filter(r=>(r.kind==="rental"?r.rental_status:r.sale_status)!=="unknown"&&(r.kind==="rental"?r.rental_status:r.sale_status)!=null).length;
  const unknown=rows.length-confirmed;
  return <AdminFrame signedIn staff={{email:staff.email,roles:staff.roles}}><div className={styles.pageHeading}><div><h1>Наличност</h1><p className={styles.muted}>Състоянието на търговската оферта е отделно от физическото състояние и публикацията.</p></div></div><form method="get" className={styles.section}><FilterField id="availability-status" name="status" label="Записан статус" options={[{value:"",label:"Всички статуси"},...["unknown","available","reserved","rented","unavailable","sold","withdrawn"].map(value=>({value,label:machineLabel(value)}))]}/><button className={styles.button}>Филтрирай</button>{search.status&&<Link className={styles.secondary} href="/admin/workspace/availability">Изчисти</Link>}</form><div className={styles.metricGrid}><div className={styles.metricCard}><h2>Записан статус · тази страница</h2><strong className={styles.metricValue}>{confirmed}</strong></div><div className={styles.metricCard}><h2>Неизвестен статус · тази страница</h2><strong className={styles.metricValue}>{unknown}</strong><p className={styles.metricNote}>Неизвестно не означава неналично.</p></div></div><section className={styles.section}>{error?<StatePanel state="unavailable">Статусите не са достъпни.</StatePanel>:<DataTable rows={rows.map(r=>({ ...r,title:titleMap.get(r.machine_id)??machineMap.get(r.machine_id)?.model??"Без заглавие",code:machineMap.get(r.machine_id)?.catalog_number??"—",status:r.kind==="rental"?r.rental_status:r.sale_status }))} getRowKey={r=>r.id} caption="Наличност на търговските оферти" emptyMessage="Няма оферти." columns={[{key:"machine",label:"Машина",render:r=><Link href={`/admin/workspace/machines/${r.machine_id}`}>{r.title} · {r.code}</Link>},{key:"kind",label:"Вид",render:r=>r.kind==="sale"?"Продажба":"Наем"},{key:"status",label:"Записан статус",render:r=><StatusBadge tone={r.status==="unknown"||!r.status?"planned":"ready"}>{machineLabel(r.status)}</StatusBadge>},{key:"review",label:"Преглед",render:r=>machineLabel(r.review_status)},{key:"edit",label:"Действие",render:r=><Link className={styles.secondary} href={`/admin/workspace/machines/${r.machine_id}?tab=${r.kind}`}>Управлявай офертата</Link>}]}/>}<nav className={styles.pagination}><span>Страница {page} от {Math.max(1,Math.ceil((count??0)/pageSize))}</span>{page>1&&<Link href={pagerHref(page-1,search)}>Предишна</Link>}{page*pageSize<(count??0)&&<Link href={pagerHref(page+1,search)}>Следваща</Link>}</nav></section><StatePanel state="not_implemented">Резервациите се съхраняват като периоди и състояния. Календарно управление не е включено, защото изисква отделни правила за конфликти и отговорност.</StatePanel></AdminFrame>;
}

async function mediaPage(search: Search) {
  const staff = await requireStaffPage("media:manage");
  const page = Math.max(1, Number(search.page) || 1);const q=(search.q??"").replace(/[,%()]/g," ").trim().slice(0,100);
  let query=staff.client.from("media_assets").select("id,original_filename,mime_type,byte_size,review_status,processing_status,ingest_recovery_status,source_provenance,created_at",{count:"exact"}).eq("media_kind","image");
  if(q)query=query.ilike("original_filename",`%${q}%`);if(search.state)query=query.eq("review_status",search.state);
  const allowedClasses=["machine_photo","detail_photo","technical_diagram"] as const;
  if(allowedClasses.includes(search.classification as typeof allowedClasses[number])) query=query.filter("source_provenance->>source_media_classification","eq",search.classification!);
  const {data:assets,count,error}=await query.order("created_at",{ascending:false}).range((page-1)*pageSize,page*pageSize-1);
  const ids=(assets??[]).map(a=>a.id);const {data:links,error:linksError}=ids.length?await staff.client.from("machine_media").select("media_id,machine_id,is_main,sort_order").in("media_id",ids).order("sort_order"): {data:[],error:null};
  const machineIds=[...new Set((links??[]).map(l=>l.machine_id))];const {data:machines,error:machinesError}=machineIds.length?await staff.client.from("machines").select("id,catalog_number,model").in("id",machineIds):{data:[],error:null};const map=new Map((machines??[]).map(m=>[m.id,m]));
  const lookupError=linksError||machinesError;
  const retryParams=new URLSearchParams();
  for(const [key,value] of Object.entries(search)) if(value) retryParams.set(key,value);
  const retryHref="/admin/workspace/media"+(retryParams.size?"?"+retryParams.toString():"");
  if(error||lookupError) {
    const code=String((error||linksError||machinesError)?.code??"unknown");
    console.warn("[admin/media] read failed", /^[A-Z0-9_]{1,24}$/.test(code)?code:"unknown");
  }
  return <AdminFrame signedIn staff={staff}><div className={styles.pageHeading}><div><h1>Медиен център</h1><p className={styles.muted}>Изображенията се показват само чрез упълномощен преглед. Оригиналите остават частни.</p></div>{count!==null&&!error&&<StatusBadge tone="ready">{count} файла</StatusBadge>}</div>
  <section className={styles.section}><form method="get" className={styles.moduleFilters}><SearchField id="media-q" name="q" label="Оригинално име" placeholder="Име на файл"/><FilterField id="media-state" name="state" label="Преглед" options={[{value:"",label:"Всички"},{value:"draft",label:"Чернова"},{value:"in_review",label:"За преглед"},{value:"approved",label:"Одобрена"},{value:"rejected",label:"Отхвърлена"}]}/><FilterField id="media-classification" name="classification" label="Класификация" options={[{value:"",label:"Всички"},{value:"machine_photo",label:"Снимка на машина"},{value:"detail_photo",label:"Детайлна снимка"},{value:"technical_diagram",label:"Техническа схема"}]}/><button className={styles.secondary}>Филтрирай</button></form>
  {error||lookupError?<div role="alert" className={styles.notice}><h2>Медийната библиотека не е достъпна</h2><p>Зареждането не успя. Опитайте отново или се обърнете към администратор.</p><a className={styles.secondary} href={retryHref}>Опитай отново</a></div>
  :!assets?.length?<StatePanel state="empty">{q||search.state||search.classification?"Няма снимки по избраните филтри.":"Няма снимки в библиотеката."}</StatePanel>:<div className={styles.mediaLibrary}>{(assets??[]).map(asset=>{const associations=(links??[]).filter(l=>l.media_id===asset.id);const ready=asset.ingest_recovery_status==="ready"&&asset.processing_status!=="failed";const provenance=asset.source_provenance as Record<string,unknown>|null;const role=String(provenance?.source_media_classification??provenance?.content_role??"").toLowerCase().replaceAll("-","_");const className=["machine_photo","machine_photograph","full_machine_photo","equipment_photo"].includes(role)?"Снимка на машина":["detail_photo","detail_photograph","component_photo","closeup"].includes(role)?"Детайлна снимка":["technical_diagram","diagram","schematic","technical_drawing","load_chart"].includes(role)?"Техническа схема":"Класификацията не е потвърдена";return <article className={styles.mediaCard} key={asset.id}>{ready&&associations[0]?<div className={styles.mediaCardPreview} role="img" aria-label={className} style={{backgroundImage:`url(/api/admin/media/${asset.id}/preview?machineId=${associations[0].machine_id}&variant=thumbnail)`}}/>:<div className={styles.mediaUnavailable}>Прегледът не е наличен</div>}<div><strong>{asset.original_filename??"Изображение без име"}</strong><small>{className}</small><small>{asset.mime_type??"Типът не е известен"} · {Number(asset.byte_size??0).toLocaleString("bg-BG")} байта</small><small>Проверка: {machineLabel(asset.review_status)} · {asset.processing_status??asset.ingest_recovery_status??"неизвестно"}</small><small>{associations.length?associations.map(a=><span key={a.machine_id}><Link href={`/admin/workspace/machines/${a.machine_id}?tab=gallery`}>{map.get(a.machine_id)?.catalog_number??"Машина"}{a.is_main?" · основно": ""}</Link><a href={`/api/admin/media/${asset.id}/preview?machineId=${a.machine_id}&variant=main`} target="_blank" rel="noreferrer">Отвори преглед</a></span>):"Без машинна връзка"}</small></div></article>})}</div>}
  {!error&&!lookupError&&<nav className={styles.pagination}><span>Страница {page} от {Math.max(1,Math.ceil((count??0)/pageSize))}</span>{page>1&&<Link href={pagerHref(page-1,search)}>Предишна</Link>}{page*pageSize<(count??0)&&<Link href={pagerHref(page+1,search)}>Следваща</Link>}</nav>}</section>
  <p className={styles.muted}>Качването и класификацията се извършват от машинното досие.</p></AdminFrame>;
}

export default async function WorkspaceModulePage({ params, searchParams }: { params: Promise<{ module: string }>; searchParams: Promise<Search> }) {
  const { module: slug } = await params;const item=WORKSPACE_MODULES.find(module=>module.slug===slug);if(!item)notFound();const search=await searchParams;
  if(slug==="sales"||slug==="rentals")return offerPage(slug,search);
  if(slug==="availability")return availabilityPage(search);
  if(slug==="media")return mediaPage(search);
  if(slug==="transport"||slug==="projects"){
    const staff=await requireStaffPage(item.permission);
    const transport=slug==="transport";
    const allowed=transport?hasPermission(staff.roles,"customers:manage")&&await inquiriesAllowed(staff,"read"):hasPermission(staff.roles,"content:draft");
    return <AdminFrame signedIn staff={staff}><h1>{item.title}</h1>
      <section className={styles.section}><h2>{transport?"Транспортни запитвания":"Представителни проекти"}</h2>
      <p>{transport?"Обработвайте входящите транспортни запитвания в клиентските запитвания.":"Управлявайте снимките за представителната страница „Проекти“."}</p>
      {allowed?<Link className={styles.secondary} href={transport?"/admin/workspace/inquiries?kind=transport":"/admin/workspace/pages/showcase?page=projects"}>{transport?"Отвори транспортните запитвания":"Отвори снимките за проекти"}</Link>:<p>Нямате права за свързания работен процес.</p>}
      <p className={styles.muted}>{transport?"Планиране и изпълнение на транспортни курсове не се управляват от този екран.":"Регистър за изпълнение на проекти не е наличен в този модул."}</p></section></AdminFrame>;
  }
  const staff=await requireStaffPage(item.permission);
  return <AdminFrame signedIn staff={{email:staff.email,roles:staff.roles}}><div className={styles.pageHeading}><div><h1>{item.title}</h1><p className={styles.muted}>{item.summary}</p></div><StatusBadge tone="planned">Предстои</StatusBadge></div><section className={styles.section}><StatePanel state="not_implemented">Този модул все още няма поддържан административен работен процес.</StatePanel></section></AdminFrame>;
}
