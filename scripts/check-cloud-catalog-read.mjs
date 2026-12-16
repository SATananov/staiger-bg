// Run explicitly by an operator with the project's .env.local. No writes or credential output.
import { createAnonymousCatalogReader, readCloudCatalog } from "../src/services/cloud-catalog/reader.ts";
try {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw Error("Missing public configuration");
  const catalog = await readCloudCatalog(createAnonymousCatalogReader({ url, key }), "bg");
  console.log(JSON.stringify({ status: "PASS", mode: "anonymous-read-only", locale: "bg", categories: catalog.categories.length, sale_offers: catalog.offers.filter(o => o.machine.kind === "sales").length, rental_offers: catalog.offers.filter(o => o.machine.kind === "rentals").length }, null, 2));
} catch {
  // Avoid logging error objects, request URLs, response bodies, or keys.
  console.error("FAIL: anonymous catalog read did not complete. Check configuration and public read permissions locally.");
  process.exitCode = 1;
}
