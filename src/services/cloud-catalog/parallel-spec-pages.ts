// PostgREST ranges are inclusive. Require an exact, consistent total before
// scheduling parallel reads, and keep the original sequential path as fallback.
export function firstPageTotal(range: string | null, length: number, max: number): number | null {
  const match = range && /^0-(\d+)\/(\d+)$/.exec(range.trim());
  if (!match || length < 1) return null;
  const end = Number(match[1]), total = Number(match[2]);
  return Number.isSafeInteger(total) && end === length - 1 && total >= length && total <= max ? total : null;
}

type Page = {page: unknown[]; range: string | null};
export async function readRemainingSpecPages(total: number, size: number, read: (offset: number) => Promise<Page>): Promise<unknown[][] | null> {
  if (!Number.isSafeInteger(size) || size < 1 || !Number.isSafeInteger(total) || total < size) return null;
  const offsets: number[] = [];
  for (let offset = size; offset < total; offset += size) offsets.push(offset);
  const pages: unknown[][] = [];
  for (let i = 0; i < offsets.length; i += 4) {
    const batch = offsets.slice(i, i + 4);
    const results = await Promise.all(batch.map(offset => read(offset)));
    for (let j = 0; j < results.length; j++) {
      const offset = batch[j], expected = Math.min(size, total - offset);
      const {page, range} = results[j];
      if (page.length !== expected || range?.trim() !== `${offset}-${offset + expected - 1}/${total}`) return null;
      pages.push(page);
    }
  }
  return pages;
}
