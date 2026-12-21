// PostgREST may enforce a smaller page size than requested. Trust a total
// only when the returned range matches the page we actually received.
export function isLastPostgrestPage(range: string | null, offset: number, length: number): boolean {
  if (!range || !Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(length) || length <= 0) return false;
  const match = /^(\d+)-(\d+)\/(\d+)$/.exec(range.trim());
  if (!match) return false;
  const [start, end, total] = match.slice(1).map(Number);
  return [start, end, total].every(Number.isSafeInteger) &&
    start === offset && end === offset + length - 1 && total === offset + length;
}
