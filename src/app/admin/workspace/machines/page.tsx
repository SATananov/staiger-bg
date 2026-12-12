import Link from "next/link";
import { requireStaffPage } from "@/lib/admin/access";
import { AdminFrame, adminStyles as styles } from "@/app/admin/admin-ui";
import { DataTable, FilterField, SearchField, StatePanel, StatusBadge } from "@/app/admin/ui/components";
import { saveMachineDossier } from "./actions";
import { machineLabel } from "./labels";

type Search = { q?: string; category?: string; state?: string; page?: string; archived?: string; sort?: string; dir?: string };

export default async function MachinesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const staff = await requireStaffPage("admin:read");
  const { q = "", category = "", state = "", page = "1", archived = "", sort = "updated_at", dir = "desc" } = await searchParams;
  const client = staff.client;
  const [{ data: categories, error: categoriesError }, { data: manufacturers, error: manufacturersError }] = await Promise.all([
    client.from("categories").select("id,slug").is("deleted_at", null).eq("is_active", true).order("sort_order").limit(500),
    client.from("manufacturers").select("id,name").order("name").limit(500),
  ]);
  let query = client.from("machines").select("id,catalog_number,category_id,manufacturer_id,model,identity_state,condition,review_status,publication_status,deleted_at,updated_at,row_version", { count: "exact" });
  query = archived === "1" ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
  if (category) query = query.eq("category_id", category);
  if (state) query = query.eq("review_status", state);
  const term = q.replace(/[,%()]/g, " ").trim().slice(0, 80);
  if (term) query = query.or(`catalog_number.ilike.%${term}%,model.ilike.%${term}%`);
  const currentPage = Math.max(1, Number.parseInt(page, 10) || 1);
  const pageSize = 20;
  const sortColumn = (["catalog_number", "model", "updated_at", "review_status"] as const).includes(sort as "catalog_number" | "model" | "updated_at" | "review_status") ? sort as "catalog_number" | "model" | "updated_at" | "review_status" : "updated_at";
  const { data: machines, count, error } = await query.order(sortColumn, { ascending: dir === "asc" }).order("id").range((currentPage - 1) * pageSize, currentPage * pageSize - 1);
  const ids = (machines ?? []).map((machine) => machine.id);
  const [{ data: listings, error: listingsError }, { data: titles, error: titlesError }] = ids.length ? await Promise.all([
    client.from("listings").select("machine_id,kind,listing_code").in("machine_id", ids).is("deleted_at", null),
    client.from("machine_translations").select("machine_id,title").in("machine_id", ids).eq("locale", "bg-BG"),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  const catNames = new Map((categories ?? []).map((row) => [row.id, row.slug]));
  const makerNames = new Map((manufacturers ?? []).map((row) => [row.id, row.name]));
  const listingNames = new Map<string, string[]>();
  for (const listing of listings ?? []) listingNames.set(listing.machine_id, [...(listingNames.get(listing.machine_id) ?? []), listing.kind === "rental" ? "Наем" : "Продажба"]);
  const titleNames = new Map((titles ?? []).map((row) => [row.machine_id, row.title]));
  const rows = (machines ?? []).map((row) => ({
    id: row.id, code: row.catalog_number, title: titlesError ? "Недостъпно" : titleNames.get(row.id) ?? row.model ?? "—",
    category: categoriesError ? "Недостъпно" : catNames.get(row.category_id) ?? "—",
    manufacturer: manufacturersError ? "Недостъпно" : makerNames.get(row.manufacturer_id ?? "") ?? "—",
    identity: machineLabel(row.identity_state), condition: machineLabel(row.condition), review: machineLabel(row.review_status),
    offerings: listingsError ? "Недостъпно" : listingNames.get(row.id)?.join(" · ") ?? "—",
    archived: row.deleted_at ? "Архивирана" : machineLabel(row.publication_status),
  }));
  const errorMessage = error ? "Списъкът с машини не е достъпен." : null;
  const createAvailable = !categoriesError && !manufacturersError && (categories?.length ?? 0) > 0;
  return <AdminFrame signedIn staff={{ email: staff.email, roles: staff.roles }}>
    <div className={styles.pageHeading}><div><p className={styles.eyebrow}>PHASE 08.1 · КАТАЛОГ</p><h1>Досие на машините</h1><p className={styles.muted}>Един физически актив може да има отделни оферти за наем и продажба.</p></div><StatusBadge tone="ready">Чернови</StatusBadge></div>
    {errorMessage ? <StatePanel state="unavailable">{errorMessage}</StatePanel> : <>
      <section className={styles.section}>
        <h2>Създай досие</h2>
        {createAvailable ? <form action={saveMachineDossier} className={styles.form}>
          <div className={styles.grid}>
            <label className={styles.field}>Инвентарен номер<input className={styles.control} name="catalogNumber" required maxLength={80}/></label>
            <label className={styles.field}>Заглавие<input className={styles.control} name="title" maxLength={240}/></label>
            <label className={styles.field}>Категория<select className={styles.control} name="categoryId" required defaultValue=""><option value="" disabled>Изберете категория</option>{(categories ?? []).map((item) => <option value={item.id} key={item.id}>{item.slug}</option>)}</select></label>
            <label className={styles.field}>Производител<select className={styles.control} name="manufacturerId" defaultValue=""><option value="">Непосочен</option>{(manufacturers ?? []).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
            <label className={styles.field}>Модел<input className={styles.control} name="model" maxLength={160}/></label>
            {staff.roles.some((role) => role === "owner" || role === "admin") ? <label className={styles.field}>Техническо състояние<select className={styles.control} name="condition"><option value="unknown">Неизвестно</option><option value="operational">Работоспособна</option><option value="maintenance">В сервиз</option><option value="retired">Изведена от употреба</option></select></label> : <input type="hidden" name="condition" value="unknown"/>}
            {staff.roles.includes("owner") && <fieldset className={styles.section}><legend>Поверителен сериен номер</legend><label className={styles.field}>Действие<select className={styles.control} name="serialAction" defaultValue="unchanged"><option value="unchanged">Без промяна</option><option value="replace">Задай или замени</option><option value="clear">Изчисти</option></select></label><label className={styles.field}>Сериен номер<input className={styles.control} name="serialNumber" autoComplete="off"/></label></fieldset>}
          </div>
          <label className={styles.field}>Описание<textarea className={styles.control} name="description" maxLength={5000} rows={3}/></label>
          <div className={styles.grid}>{(["rental", "sale"] as const).map((kind) => <fieldset className={styles.section} key={kind}><legend>{kind === "rental" ? "Оферта за наем" : "Оферта за продажба"}</legend><label><input type="checkbox" name={`${kind}Enabled`}/> Създай оферта</label><label className={styles.field}>Код<input className={styles.control} name={`${kind}Code`} maxLength={80}/></label><label className={styles.field}>Заглавие<input className={styles.control} name={`${kind}Title`} maxLength={240}/></label><label className={styles.field}>Описание<input className={styles.control} name={`${kind}Description`} maxLength={5000}/></label></fieldset>)}</div>
          <button className={styles.button} type="submit">Запази чернова</button>
        </form> : <StatePanel state="unavailable">Категориите или производителите не са достъпни, или липсва категория за ново досие.</StatePanel>}
      </section>
      <section className={styles.section}><h2>Съществуващи машини</h2>
        <form method="get" className={styles.grid}>
          <SearchField id="machine-q" label="Търсене по инвентарен номер или модел" name="q" placeholder="номер или модел"/>
          <FilterField id="machine-category" label="Категория" name="category" options={(categories ?? []).map((item) => ({ value: item.id, label: item.slug }))}/>
          <FilterField id="machine-state" label="Преглед" name="state" options={[{ value: "draft", label: "Чернова" }, { value: "in_review", label: "За преглед" }, { value: "approved", label: "Одобрена" }, { value: "rejected", label: "Отхвърлена" }]}/>
          <FilterField id="machine-sort" label="Подреди по" name="sort" options={[{ value: "updated_at", label: "Последна промяна" }, { value: "catalog_number", label: "Инвентарен номер" }, { value: "model", label: "Модел" }, { value: "review_status", label: "Статус на преглед" }]}/>
          <FilterField id="machine-dir" label="Посока" name="dir" options={[{ value: "desc", label: "Низходящо" }, { value: "asc", label: "Възходящо" }]}/>
          <label className={styles.field}>Архивирани<input type="checkbox" name="archived" value="1" defaultChecked={archived === "1"}/></label><button className={styles.secondary}>Филтрирай</button>
        </form>
        {titlesError && <StatePanel state="unavailable">Заглавията на машините не са достъпни.</StatePanel>}
        <p className={styles.muted}>{count ?? "—"} записа · страница {currentPage}</p>
        {count === null ? <StatePanel state="unavailable">Броят записи не е достъпен.</StatePanel> : <DataTable rows={rows} getRowKey={(row) => row.id} caption="Каталог машини" emptyMessage="Няма машини за избраните филтри." columns={[
          { key: "code", label: "Инвентарен №", render: (row) => <Link href={`/admin/workspace/machines/${row.id}`}>{row.code}</Link> },
          { key: "title", label: "Заглавие / модел", render: (row) => row.title }, { key: "category", label: "Категория", render: (row) => row.category },
          { key: "manufacturer", label: "Производител", render: (row) => row.manufacturer }, { key: "identity", label: "Идентичност", render: (row) => row.identity },
          { key: "condition", label: "Състояние", render: (row) => row.condition }, { key: "offerings", label: "Оферти", render: (row) => row.offerings },
          { key: "review", label: "Преглед", render: (row) => row.review }, { key: "archived", label: "Статус", render: (row) => row.archived },
        ]}/>}
        <nav className={styles.pagination} aria-label="Страници"><span>Страница {currentPage} от {Math.max(1, Math.ceil((count ?? 0) / pageSize))}</span>{currentPage > 1 && <Link href={`?q=${encodeURIComponent(q)}&category=${category}&state=${state}&sort=${sortColumn}&dir=${dir}&page=${currentPage - 1}&archived=${archived}`}>Предишна</Link>}{currentPage * pageSize < (count ?? 0) && <Link href={`?q=${encodeURIComponent(q)}&category=${category}&state=${state}&sort=${sortColumn}&dir=${dir}&page=${currentPage + 1}&archived=${archived}`}>Следваща</Link>}</nav>
      </section>
    </>}
  </AdminFrame>;
}
