export type ActivitySummary = {staffTotal:number; staffOnline:number; visitorsOnline:number | null; visitorsToday:number | null};

export function parseActivitySummary(value: unknown, visitorsEnabled: boolean): ActivitySummary | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  function counter(key: string) {
    const n = row[key];
    return typeof n === "number" && Number.isSafeInteger(n) && n >= 0 ? n : null;
  }
  const staffTotal = counter("staffTotal"), staffOnline = counter("staffOnline");
  const visitorsOnline = visitorsEnabled ? counter("visitorsOnline") : null;
  const visitorsToday = visitorsEnabled ? counter("visitorsToday") : null;
  if (staffTotal === null || staffOnline === null || staffOnline > staffTotal) return null;
  if (visitorsEnabled && (visitorsOnline === null || visitorsToday === null || visitorsOnline > 16384 || visitorsToday > 16384)) return null;
  return {staffTotal,staffOnline,visitorsOnline,visitorsToday};
}
