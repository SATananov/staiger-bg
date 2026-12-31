export function catalogHasFilters(query: Record<string, string | string[] | undefined>, fixedCategory: boolean, activeCount: number, availability = ""): boolean {
  const value = (key: string) => typeof query[key] === "string" ? (query[key] as string).trim() : "";
  return Boolean(value("q") || (!fixedCategory && value("category")) || activeCount || availability);
}

export function showCatalogPagination(pages: number): boolean {
  return pages > 1;
}
