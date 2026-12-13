export type CatalogueSearch = Partial<Record<
  "q" | "category" | "manufacturer" | "state" | "identity" | "publication" | "offer" | "source" | "create" | "page" | "sort" | "dir" | "layout" | "archived" | "size",
  string
>>;

const catalogueKeys = ["q", "category", "manufacturer", "state", "identity", "publication", "offer", "source", "create", "page", "sort", "dir", "layout", "archived", "size"] as const;

export function resolveCataloguePageSize(value?: string): 25 | 50 | 100 {
  return value === "50" ? 50 : value === "100" ? 100 : 25;
}

export function buildCatalogueHref(search: CatalogueSearch, changes: CatalogueSearch = {}, pathname = "/admin/workspace/machines") {
  const values = { ...search, ...changes };
  const params = new URLSearchParams();
  for (const key of catalogueKeys) {
    const value = values[key];
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export function buildMachineDossierHref(machineId: string, search: CatalogueSearch) {
  const returnTo = buildCatalogueHref(search, { page: search.page ?? "1" });
  const params = new URLSearchParams();
  if (search.create === "sale" || search.create === "rental") params.set("tab", search.create);
  params.set("returnTo", returnTo);
  return `/admin/workspace/machines/${encodeURIComponent(machineId)}?${params.toString()}`;
}

export function buildCataloguePageHref(page: number, search: CatalogueSearch) {
  return buildCatalogueHref(search, { page: String(Math.max(1, page)) });
}
