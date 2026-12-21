// Opt-in diagnostics. Stage names contain only known relation names and locales.
// Never log credentials, request URLs, row contents or error messages.
export async function measureCloudRead<T>(stage: string, task: () => Promise<T>): Promise<T> {
  if (process.env.STAIGER_CATALOG_TIMING !== "1") return task();
  const start = performance.now();
  let outcome: "ok" | "error" = "error";
  try {
    const result = await task();
    outcome = "ok";
    return result;
  } finally {
    console.log(JSON.stringify({ event: "staiger.catalog.timing", stage, outcome,
      durationMs: Math.round((performance.now() - start) * 10) / 10 }));
  }
}
