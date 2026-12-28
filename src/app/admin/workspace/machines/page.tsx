import {requireMachineAccess} from "@/app/admin/staff/machine-access-check";
import {translatedNames} from "@/data/categories";
import type {Locale} from "@/config/locales";
const contentLocales:Record<Locale,string>={bg:"bg-BG",en:"en-GB",el:"el-GR",sr:"sr-Latn-RS"};
import {getAdminLocale} from "@/lib/admin/admin-locale-server";
import {translateAdmin} from "@/lib/admin/admin-translations";
import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { DataTable, StatePanel, StatusBadge } from "@/app/admin/ui/components";
import { buildCatalogueHref, buildCataloguePageHref, buildMachineDossierHref, resolveCataloguePageSize, type CatalogueSearch } from "./catalogue-state";
import { machineLabel } from "./labels";
import { chooseMachineAdminPreview, normalizedMediaRole } from "./image-selection";
import { CataloguePhotoPreview } from "./catalogue-photo-preview";
import {hasPermission} from "@/lib/admin/permissions";
import ui from "./catalogue-workspace.module.css";

type Search = CatalogueSearch & { archived?: string };
type MachineRow = {
  id: string; code: string; title: string; model: string; maker: string; category: string;
  identity: string; condition: string; review: string; publication: string; source: string;
  offers: string; availability: string; image: string | null; imageAlt: string; imageProvisional: boolean; keySpecs: string[];
};

function displaySpec(value: Record<string, unknown>) {
  const raw = value.text_value ?? value.integer_value ?? value.decimal_value ?? value.enum_value;
  if (raw !== null && raw !== undefined) return `${String(raw)}${value.value_unit ? ` ${String(value.value_unit)}` : ""}`;
  if (typeof value.boolean_value === "boolean") return value.boolean_value ? "Да" : "Не";
  if (value.dimensions_value && typeof value.dimensions_value === "object") {
    return Object.entries(value.dimensions_value as Record<string, { value: string | number; unit: string }>).map(([key, part]) => `${machineLabel(key)} ${part.value} ${part.unit}`).join(" · ");
  }
  return "";
}

export default async function MachinesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const adminLocale=await getAdminLocale();
  const tr=(text:string)=>translateAdmin(adminLocale,text);
  const contentLocale=contentLocales[adminLocale];
  const trLabels=(text:string)=>text.split(" · ").map(tr).join(" · ");
  const staff = await requireStaffPage("admin:read");
 await requireMachineAccess(staff);
  const s = await searchParams;
  const layout = s.layout === "cards" ? "cards" : "table";
  const pageSize = resolveCataloguePageSize(s.size);
  const page = Math.max(1, Math.min(10000, Number(s.page) || 1));
  const q = (s.q ?? "").replace(/[,%()]/g, " ").trim().slice(0, 100);
  const archived = s.archived === "1";

  const [{ data: categories, error: categoryError }, { data: manufacturers, error: manufacturerError }, { data: categoryTranslations, error: translationError }] = await Promise.all([
    staff.client.from("categories").select("id,slug").is("deleted_at", null).order("sort_order").limit(500),
    staff.client.from("manufacturers").select("id,name").order("name").limit(500),
    staff.client.from("category_translations").select("category_id,locale,name").in("locale", [...new Set(["bg-BG",contentLocale])]),
  ]);
  const categoryNames = new Map((categoryTranslations ?? []).map((row) => [row.category_id+":"+row.locale, row.name]));
  const categoryName = new Map((categories ?? []).map(category => [category.id,
    categoryNames.get(category.id+":"+contentLocale) ??
    translatedNames[category.slug]?.[adminLocale] ??
    categoryNames.get(category.id+":bg-BG") ?? category.slug
  ]));
  let offerMachineIds: string[] | null = null;
  if (s.offer === "sale" || s.offer === "rental") {
    const { data: offerRows } = await staff.client.from("listings").select("machine_id").eq("kind", s.offer).is("deleted_at", null).limit(5000);
    offerMachineIds = [...new Set((offerRows ?? []).map((row) => row.machine_id))];
  }
  let titleMachineIds: string[] | null = null;
  if (q) {
    const { data: matching } = await staff.client.from("machine_translations").select("machine_id").eq("locale", "bg-BG").ilike("title", `%${q}%`).limit(1000);
    titleMachineIds = (matching ?? []).map((row) => row.machine_id);
  }

  let query = staff.client.from("machines").select("id,catalog_number,category_id,manufacturer_id,model,identity_state,condition,review_status,publication_status,deleted_at,updated_at,row_version", { count: "exact" });
  query = archived ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
  if (s.source === "m09") query = query.like("catalog_number", "M09-%");
  else if (s.source === "other") query = query.not("catalog_number", "like", "M09-%");
  if (s.category) query = query.eq("category_id", s.category);
  if (s.manufacturer) query = query.eq("manufacturer_id", s.manufacturer);
  if (s.state) query = query.eq("review_status", s.state);
  if (s.identity) query = query.eq("identity_state", s.identity);
  if (["draft", "published", "archived"].includes(s.publication ?? "")) query = query.eq("publication_status", s.publication!);
  if (offerMachineIds) query = offerMachineIds.length ? query.in("id", offerMachineIds) : query.eq("id", "00000000-0000-0000-0000-000000000000");
  if (q) {
    const terms = [`catalog_number.ilike.%${q}%`, `model.ilike.%${q}%`];
    if (titleMachineIds?.length) terms.push(`id.in.(${titleMachineIds.join(",")})`);
    query = query.or(terms.join(","));
  }
  const sort = (["catalog_number", "model", "updated_at", "created_at", "review_status"] as const).find((value) => value === s.sort) ?? "created_at";
  const ascending = s.dir === "asc";
  const { data: machines, count, error } = await query.order(sort, { ascending }).order("id").range((page - 1) * pageSize, page * pageSize - 1);
  const machineRows = machines ?? [];
  const ids = machineRows.map((machine) => machine.id);

  const [{ data: listings, error: listingError }, { data: titles }, { data: galleryRows }] = ids.length ? await Promise.all([
    staff.client.from("listings").select("machine_id,kind,review_status,publication_status,rental_status,sale_status").in("machine_id", ids).is("deleted_at", null),
    staff.client.from("machine_translations").select("machine_id,title").eq("locale", "bg-BG").in("machine_id", ids),
    staff.client.from("machine_media").select("machine_id,media_id,is_main,sort_order").in("machine_id", ids).is("deleted_at", null).order("is_main", { ascending: false }).order("sort_order").limit(pageSize * 5),
  ]) : [{ data: [], error: null }, { data: [] }, { data: [] }];
  const rowListings = new Map<string, NonNullable<typeof listings>>();
  for (const listing of listings ?? []) rowListings.set(listing.machine_id, [...(rowListings.get(listing.machine_id) ?? []), listing]);
  const candidates = new Map<string, { id: string; isMain: boolean }[]>();
  for (const row of galleryRows ?? []) {
    const list = candidates.get(row.machine_id) ?? [];
    if (list.length < 10) list.push({ id: row.media_id, isMain: row.is_main });
    candidates.set(row.machine_id, list);
  }
  const assetIds = [...new Set([...candidates.values()].flat().map((row) => row.id))];
  const { data: assets } = assetIds.length ? await staff.client.from("media_assets").select("id,original_filename,mime_type,review_status,ingest_recovery_status,processing_status,source_provenance").in("id", assetIds) : { data: [] };
  const assetById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const mediaByMachine = new Map<string, { id: string; provisional: boolean }>();
  for (const [machineId, mediaRows] of candidates) {
    const selection = chooseMachineAdminPreview(mediaRows.flatMap((row) => {
      const asset = assetById.get(row.id);
      return asset ? [{
        id: row.id, isMain: row.isMain, reviewStatus: asset.review_status, role: normalizedMediaRole(asset.source_provenance),
        filename: asset.original_filename, mimeType: asset.mime_type, ingestStatus: asset.ingest_recovery_status, processingStatus: asset.processing_status,
      }] : [];
    }));
    if (selection) mediaByMachine.set(machineId, { id: selection.image.id, provisional: selection.provisional });
  }

  const specsByMachine = new Map<string, string[]>();
  if (layout === "cards" && ids.length) {
    const [{ data: specValues }, { data: definitions }] = await Promise.all([
      staff.client.from("machine_specifications").select("machine_id,definition_id,text_value,integer_value,decimal_value,boolean_value,enum_value,dimensions_value,value_unit").in("machine_id", ids).limit(pageSize * 30),
      staff.client.from("specification_definitions").select("id,stable_key,sort_order").in("category_id", [...new Set(machineRows.map((row) => row.category_id))]).eq("is_active", true).order("sort_order").limit(1000),
    ]);
    const definitionIds = [...new Set((specValues ?? []).map((value) => value.definition_id))];
    const { data: specLabels } = definitionIds.length ? await staff.client.from("specification_definition_translations").select("definition_id,label").eq("locale", "bg-BG").in("definition_id", definitionIds) : { data: [] };
    const labels = new Map((specLabels ?? []).map((label) => [label.definition_id, label.label]));
    const orderedDefinitions = new Map((definitions ?? []).map((definition) => [definition.id, definition]));
    for (const value of specValues ?? []) {
      const text = displaySpec(value as unknown as Record<string, unknown>);
      if (!text) continue;
      const list = specsByMachine.get(value.machine_id) ?? [];
      const label = (labels.get(value.definition_id) ?? orderedDefinitions.get(value.definition_id)?.stable_key ?? "Характеристика").replace(/[:：]\s*$/, "");
      if (list.length < 3) list.push(`${label}: ${text}`);
      specsByMachine.set(value.machine_id, list);
    }
  }

  const makerName = new Map((manufacturers ?? []).map((manufacturer) => [manufacturer.id, manufacturer.name]));
  const titleName = new Map((titles ?? []).map((row) => [row.machine_id, row.title]));
  const rows: MachineRow[] = machineRows.map((machine) => {
    const offers = (rowListings.get(machine.id) ?? []).filter((listing) => !s.offer || listing.kind === s.offer);
    const offerLabels = [...new Set(offers.map((listing) => listing.kind === "sale" ? "Продажба" : "Наем"))];
    const availability = [...new Set(offers.map((listing) => machineLabel(listing.kind === "sale" ? listing.sale_status : listing.rental_status)).filter((label) => label !== "—"))];
    const imageSelection = mediaByMachine.get(machine.id) ?? null;
    const image = imageSelection?.id ?? null;
    return {
      id: machine.id, code: machine.catalog_number, title: titleName.get(machine.id) ?? machine.model ?? tr("Без заглавие"),
      model: machine.model ?? tr("Моделът не е посочен"), maker: makerName.get(machine.manufacturer_id ?? "") ?? tr("Производителят не е посочен"),
      category: categoryName.get(machine.category_id) ?? (categories ?? []).find((category) => category.id === machine.category_id)?.slug ?? "—",
      identity: machineLabel(machine.identity_state), condition: machineLabel(machine.condition), review: machineLabel(machine.review_status),
      publication: machineLabel(machine.publication_status), source: machine.catalog_number.startsWith("M09-") ? "Импортирано от стария сайт" : "Друг източник",
      offers: listingError ? "Временно недостъпни" : offerLabels.join(" · ") || "Без активна оферта",
      availability: availability.length ? availability.join(" · ") : "Неизвестна",
      image, imageProvisional: imageSelection?.provisional ?? false,
      imageAlt: image ? `${titleName.get(machine.id) ?? machine.model ?? "Машина"} — ${imageSelection?.provisional ? "временна административна визуализация" : "основна снимка"}` : "Няма налична снимка",
      keySpecs: specsByMachine.get(machine.id) ?? [],
    };
  });
  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const activeFilters = Boolean(q || s.category || s.manufacturer || s.offer || s.state || s.identity || s.publication || s.source || s.archived);
  const returnSearch = { ...s, page: String(page), size: String(pageSize), layout };
  const tableHref = buildCatalogueHref(returnSearch, { layout: "table", page: "1" });
  const cardsHref = buildCatalogueHref(returnSearch, { layout: "cards", page: "1" });

  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <div className={`${styles.pageHeading} ${ui.heading}`}>
      <div><p className={styles.eyebrow}>{tr("КАТАЛОГ И МАШИННИ ДОСИЕТА")}</p><h1>{archived ? tr("Архивирани машини") : tr("Всички машини")}</h1><p className={styles.muted}>{s.create === "sale" ? tr("Изберете досие за оферта за продажба.") : s.create === "rental" ? tr("Изберете досие за оферта за наем.") : tr("Намерете машина и отворете досието ѝ за работа.")}</p></div>
      {hasPermission(staff.roles,"content:draft")&&<Link className={styles.button} href="/admin/workspace/machines/new">{tr("Нова машина")}</Link>}
    </div>
    {error ? <StatePanel state="unavailable">{tr("Списъкът с машини временно не е достъпен.")}</StatePanel> : <section className={`${styles.section} ${styles.catalogue} ${ui.catalogue}`}>
      <form method="get" className={`${styles.catalogueFilters} ${ui.filters}`}>
        <div className={`${styles.cataloguePrimaryFilters} ${ui.primary}`}>
          <label className={`${styles.field} ${styles.catalogueSearch}`}>{tr("Търсене")}<input className={styles.control} type="search" name="q" defaultValue={s.q ?? ""} placeholder={tr("Заглавие, модел или инвентарен №")} /></label>
            <label className={styles.field}>{tr("Категория")}<select className={styles.control} name="category" defaultValue={s.category ?? ""}><option value="">{tr("Всички категории")}</option>{(categories ?? []).map((category) => <option key={category.id} value={category.id}>{categoryName.get(category.id) ?? category.slug}</option>)}</select></label>
          <label className={styles.field}>{tr("Оферта")}<select className={styles.control} name="offer" defaultValue={s.offer ?? ""}><option value="">{tr("Всички")}</option><option value="sale">{tr("Продажба")}</option><option value="rental">{tr("Наем")}</option></select></label>
          <label className={styles.field}>{tr("Преглед")}<select className={styles.control} name="state" defaultValue={s.state ?? ""}><option value="">{tr("Всички")}</option>{["draft", "in_review", "approved", "rejected"].map((value) => <option key={value} value={value}>{tr(machineLabel(value))}</option>)}</select></label>
        </div>
        <nav aria-label={tr("Бързи филтри")} className={ui.chips}>
          {[
            {label:tr("Всички"),active:!s.publication&&!archived,changes:{publication:"",archived:"",page:"1"}},
            {label:tr("Чернови"),active:s.publication==="draft"&&!archived,changes:{publication:"draft",archived:"",page:"1"}},
            {label:tr("Публикувани"),active:s.publication==="published"&&!archived,changes:{publication:"published",archived:"",page:"1"}},
            {label:tr("Архив"),active:archived,changes:{publication:"",archived:"1",page:"1"}},
          ].map(item=><Link key={item.label} href={buildCatalogueHref(s,item.changes)}
            aria-current={item.active?"page":undefined}>{item.label}</Link>)}
        </nav>
        <details className={styles.advancedFilters} open={Boolean(s.source || s.manufacturer || s.identity || s.publication || (s.sort && s.sort!=="created_at") || s.dir==="asc")}>
          <summary>{tr("Допълнителни филтри и сортиране")}</summary>
          <div className={styles.advancedFilterGrid}>
          <label className={styles.field}>{tr("На страница")}<select className={styles.control} name="size" defaultValue={String(pageSize)}><option value="25">25</option><option value="50">50</option><option value="100">100</option></select></label>

          <label className={styles.field}>{tr("Източник")}<select className={styles.control} name="source" defaultValue={s.source ?? ""}><option value="">{tr("Всички")}</option><option value="m09">{tr("Импортирано от стария сайт")}</option><option value="other">{tr("Друг източник")}</option></select></label>
            <label className={styles.field}>{tr("Производител")}<select className={styles.control} name="manufacturer" defaultValue={s.manufacturer ?? ""}><option value="">{tr("Всички производители")}</option>{(manufacturers ?? []).map((manufacturer) => <option key={manufacturer.id} value={manufacturer.id}>{manufacturer.name}</option>)}</select></label>
            <label className={styles.field}>{tr("Идентичност")}<select className={styles.control} name="identity" defaultValue={s.identity ?? ""}><option value="">{tr("Всички")}</option>{["unverified", "provisional", "confirmed", "rejected"].map((value) => <option key={value} value={value}>{tr(machineLabel(value))}</option>)}</select></label>
            <label className={styles.field}>{tr("Публикация")}<select className={styles.control} name="publication" defaultValue={s.publication ?? ""}><option value="">{tr("Всички")}</option>{["draft", "published", "archived"].map((value) => <option key={value} value={value}>{tr(machineLabel(value))}</option>)}</select></label>
            <label className={styles.field}>{tr("Подреди по")}<select className={styles.control} name="sort" defaultValue={sort}><option value="created_at">{tr("Дата на създаване")}</option><option value="updated_at">{tr("Последна промяна")}</option><option value="catalog_number">{tr("Инвентарен №")}</option><option value="model">{tr("Модел")}</option><option value="review_status">{tr("Преглед")}</option></select></label>
            <label className={styles.field}>{tr("Посока")}<select className={styles.control} name="dir" defaultValue={ascending ? "asc" : "desc"}><option value="desc">{tr("Намаляваща")}</option><option value="asc">{tr("Нарастваща")}</option></select></label>
          </div>
        </details>
        <input type="hidden" name="layout" value={layout} />
        {s.create&&<input type="hidden" name="create" value={s.create}/>}
        {archived&&<input type="hidden" name="archived" value="1"/>}
        <div className={styles.catalogueFilterActions}><Link className={styles.secondary} href={buildCatalogueHref(s, { sort: "created_at", dir: "desc", page: "1" })}>{tr("Най-нови първо")}</Link><button className={styles.button} type="submit">{tr("Приложи филтрите")}</button>{activeFilters && <Link className={styles.secondary} href={buildCatalogueHref({}, { layout, create:s.create, page: "1", size: String(pageSize) })}>{tr("Изчисти филтрите")}</Link>}</div>
      </form>

      <div className={`${styles.catalogueResultsBar} ${ui.results}`}>
        <p><strong>{total.toLocaleString(adminLocale)}</strong> {archived ? tr("архивирани досиета") : tr("машинни досиета")}{activeFilters ? tr(" по зададените критерии") : ""}</p>
        <nav className={styles.viewToggle} aria-label={tr("Изглед на каталога")}>
          <Link href={tableHref} aria-current={layout === "table" ? "page" : undefined}>{tr("Таблица")}</Link>
          <Link href={cardsHref} aria-current={layout === "cards" ? "page" : undefined}>{tr("Карти")}</Link>
        </nav>
      </div>
      {translationError || categoryError || manufacturerError ? <StatePanel state="unavailable">{tr("Част от имената за филтрите временно липсват; наличните машини остават видими.")}</StatePanel> : null}

      {layout === "cards" ? <div className={styles.machineCards}>
        {rows.map((row) => <article className={styles.machineCard} key={row.id}>
          {row.image ? <div className={styles.machineCardPreviewWrap}><CataloguePhotoPreview src={`/api/admin/media/${row.image}/preview?machineId=${row.id}&variant=thumbnail`} alt={row.imageAlt}/>{row.imageProvisional && <span className={styles.provisionalImageBadge}>{tr("Временен преглед")}</span>}</div> : <div className={styles.machineCardPreviewFallback}><span>{tr("Няма налична снимка")}</span></div>}
          <div className={styles.machineCardBody}>
            <div className={styles.machineCardMeta}><StatusBadge tone="neutral">{row.code}</StatusBadge><span>{tr(row.source)}</span></div>
            <h2><Link href={buildMachineDossierHref(row.id, returnSearch)}>{row.title}</Link></h2>
            <p>{row.maker} · {row.model}</p><p>{row.category}</p>
            {row.keySpecs.length > 0 && <ul className={styles.machineCardSpecs}>{row.keySpecs.map((spec) => <li key={spec}>{spec}</li>)}</ul>}
            <div className={styles.machineCardStatuses}><StatusBadge tone={row.review === "Одобрена" ? "ready" : "planned"}>{tr("Преглед")} · {tr(row.review)}</StatusBadge><StatusBadge tone={row.publication === "Публикувана" ? "ready" : "neutral"}>{tr("Публикация")} · {tr(row.publication)}</StatusBadge><span>{trLabels(row.offers)} · {trLabels(row.availability)}</span></div>
            <Link className={styles.secondary} href={buildMachineDossierHref(row.id, returnSearch)}>{tr("Отвори досието")}</Link>
          </div>
        </article>)}
      </div> : <div className={ui.tableArea}><DataTable rows={rows} getRowKey={(row) => row.id} caption={tr("Каталог с машинни досиета")} emptyMessage={tr("Няма машини по зададените критерии.")} columns={[
        { key: "image", label: tr("Снимка"), render: (row) => row.image ? <span className={styles.catalogueThumbCell}><Link className={styles.catalogueThumb} href={buildMachineDossierHref(row.id, returnSearch)} aria-label={`${tr("Отвори досието за")} ${row.title}${row.imageProvisional ? " · "+tr("Временен преглед") : ""}`}><CataloguePhotoPreview compact src={`/api/admin/media/${row.image}/preview?machineId=${row.id}&variant=thumbnail`} alt={row.imageAlt}/></Link>{row.imageProvisional && <small className={styles.provisionalImageBadge}>{tr("Преглед")}</small>}</span> : <span className={styles.catalogueThumbFallback} aria-label={tr("Няма снимка")}>—</span> },
        { key: "machine", label: tr("Машина"), render: (row) => <div className={ui.machineIdentity}><Link className={styles.machineCodeLink} href={buildMachineDossierHref(row.id, returnSearch)}>{row.code}</Link><Link className={styles.machineTitleLink} href={buildMachineDossierHref(row.id, returnSearch)}>{row.title}</Link>{row.maker !== tr("Производителят не е посочен") && <small>{row.maker}</small>}</div> },
        { key: "category", label: tr("Категория"), render: (row) => row.category },
        { key: "offer", label: tr("Продажба / наем"), render: (row) => <div className={ui.stacked}><span>{trLabels(row.offers)}</span><small>{tr("Наличност")}: {trLabels(row.availability)}</small></div> },
        { key: "status", label: tr("Статус"), render: (row) => <div className={ui.stacked}><StatusBadge tone={row.review==="Одобрена"?"ready":"planned"}>{tr(row.review)}</StatusBadge><StatusBadge tone={row.publication==="Публикувана"?"ready":"neutral"}>{tr(row.publication)}</StatusBadge></div> },
        { key: "action", label: tr("Действие"), render: (row) => <Link className={styles.tableAction} href={buildMachineDossierHref(row.id, returnSearch)}>{tr("Отвори досието")}</Link> },
      ]} /></div>}

      <nav className={styles.cataloguePagination} aria-label={tr("Страници на каталога")}>
        <span>{tr("Страница")+" "}<strong>{page}</strong>{" "+tr("от")+" "}<strong>{totalPages}</strong></span>
        <div className={styles.paginationLinks}>
          {page > 1 && <Link href={buildCataloguePageHref(1, returnSearch)}>{tr("Първа")}</Link>}
          {page > 1 && <Link href={buildCataloguePageHref(page - 1, returnSearch)}>{tr("Предишна")}</Link>}
          <span aria-current="page">{page}</span>
          {page < totalPages && <Link href={buildCataloguePageHref(page + 1, returnSearch)}>{tr("Следваща")}</Link>}
          {page < totalPages && <Link href={buildCataloguePageHref(totalPages, returnSearch)}>{tr("Последна")}</Link>}
        </div>
      </nav>
    </section>}
  </AdminFrame>;
}
