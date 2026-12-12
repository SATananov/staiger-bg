import "server-only";
import { open, stat } from "node:fs/promises";
import { inflateRawSync } from "node:zlib";

export const M09_ARCHIVE_SHA256 = "3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d";
export const M09_PILOT_LISTINGS = [
  "1a985efa-2834-5faa-a084-977984ccb947", // SMK 40, rental with specifications, image, and PDF
  "22a762f7-cc0a-5b26-9764-2647b79c2c13", // DEMAG AC 80-2, sale with specifications, image, and PDF
] as const;
export const M09_BATCH_SIZE = 4;
const ARCHIVE_PATH = "C:\\Users\\stana\\Desktop\\STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip";
const DATA_ROOT = "data/import/M09/relational_datasets/";

export function assertM09LocalRuntime(): void {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:56321"
    || (process.env.SUPABASE_URL && process.env.SUPABASE_URL !== "http://127.0.0.1:56321")
    || process.env.M09_IMPORT_SUPABASE_URL !== "http://127.0.0.1:56321"
    || process.env.M09_IMPORT_DOCKER_PROJECT !== "staiger-bg-phase08-local"
    || !process.env.M09_IMPORT_LOCAL_SERVICE_ROLE_KEY) throw new Error("local_import_environment_mismatch");
}

// Archive JSON rows vary by source table and are preserved verbatim as import evidence.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
export type PilotListing = {
  source: Row;
  category: Row;
  specifications: Array<{ source: Row; normalized: Row | null; definition: Row | null }>;
  media: Array<{ reference: Row; asset: Row; bytes: Buffer }>;
};
export type M09SourceMediaSummary = {
  imageReferences: number;
  distinctImageListingAssetPairs: number;
  duplicateImageReferencesWithinListing: number;
  uniqueImageAssets: number;
  pdfReferences: number;
  distinctPdfListingAssetPairs: number;
  duplicatePdfReferencesWithinListing: number;
  uniquePdfAssets: number;
};

async function readAt(handle: Awaited<ReturnType<typeof open>>, length: number, position: number): Promise<Buffer> {
  const buffer = Buffer.alloc(length);
  const { bytesRead } = await handle.read(buffer, 0, length, position);
  if (bytesRead !== length) throw new Error("Archive entry ended unexpectedly.");
  return buffer;
}

async function readZipEntry(entryName: string): Promise<Buffer> {
  const handle = await open(ARCHIVE_PATH, "r");
  try {
    const file = await stat(ARCHIVE_PATH);
    const tailLength = Math.min(file.size, 65_557);
    const tail = await readAt(handle, tailLength, file.size - tailLength);
    let eocd = -1;
    for (let i = tail.length - 22; i >= 0; i--) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("Archive directory was not found.");
    const count = tail.readUInt16LE(eocd + 10);
    const centralSize = tail.readUInt32LE(eocd + 12);
    const centralOffset = tail.readUInt32LE(eocd + 16);
    if (count === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) throw new Error("ZIP64 archives are not supported.");
    const central = await readAt(handle, centralSize, centralOffset);
    let cursor = 0;
    for (let i = 0; i < count; i++) {
      if (central.readUInt32LE(cursor) !== 0x02014b50) throw new Error("Archive directory is malformed.");
      const method = central.readUInt16LE(cursor + 10);
      const compressedSize = central.readUInt32LE(cursor + 20);
      const uncompressedSize = central.readUInt32LE(cursor + 24);
      const nameLength = central.readUInt16LE(cursor + 28);
      const extraLength = central.readUInt16LE(cursor + 30);
      const commentLength = central.readUInt16LE(cursor + 32);
      const localOffset = central.readUInt32LE(cursor + 42);
      const name = central.toString("utf8", cursor + 46, cursor + 46 + nameLength);
      if (name === entryName) {
        if (uncompressedSize > 30 * 1024 * 1024 || compressedSize > 30 * 1024 * 1024) throw new Error("Selected archive entry exceeds the importer limit.");
        const header = await readAt(handle, 30, localOffset);
        if (header.readUInt32LE(0) !== 0x04034b50) throw new Error("Selected archive entry header is malformed.");
        const dataOffset = localOffset + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
        const compressed = await readAt(handle, compressedSize, dataOffset);
        const bytes = method === 0 ? compressed : method === 8 ? inflateRawSync(compressed, { maxOutputLength: 30 * 1024 * 1024 }) : null;
        if (!bytes || bytes.length !== uncompressedSize) throw new Error(`Unsupported or invalid archive entry: ${entryName}`);
        return bytes;
      }
      cursor += 46 + nameLength + extraLength + commentLength;
    }
    throw new Error(`Archive entry not found: ${entryName}`);
  } finally { await handle.close(); }
}

async function readJsonl(file: string): Promise<Row[]> {
  const text = (await readZipEntry(DATA_ROOT + file + ".jsonl")).toString("utf8");
  return text.split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line) as Row);
}

export async function loadM09Pilot(options: { offset?: number; limit?: number; full?: boolean; metadataOnly?: boolean; listingIds?: string[]; mediaKeys?: Set<string> } = {}): Promise<{ listings: PilotListing[]; unresolved: number; total: number; categories: Row[]; sourceMedia: M09SourceMediaSummary }> {
  const [listings, categories, refs, assets, sourceRows, values, definitions] = await Promise.all([
    readJsonl("machine_listings"), readJsonl("categories"), readJsonl("media_references"),
    readJsonl("media_assets"), readJsonl("specification_source_rows"),
    readJsonl("listing_specifications"), readJsonl("specification_definitions"),
  ]);
  const listingById = new Map(listings.map((row) => [row.listing_id, row]));
  const categoryById = new Map(categories.map((row) => [row.category_id, row]));
  const assetById = new Map(assets.map((row) => [row.media_asset_id, row]));
  const valueById = new Map(values.map((row) => [row.specification_value_id, row]));
  const definitionById = new Map(definitions.map((row) => [row.definition_id, row]));
  const refsByListing = new Map<string, Row[]>();
  const imagePairs = new Set<string>();
  const pdfPairs = new Set<string>();
  const imageAssets = new Set<string>();
  const pdfAssets = new Set<string>();
  let imageReferences = 0;
  let pdfReferences = 0;
  for (const row of refs) {
    if (!["image", "pdf"].includes(row.reference_kind)) continue;
    const pair = `${row.listing_id}:${row.media_asset_id}`;
    if (row.reference_kind === "image") {
      imageReferences++;
      imagePairs.add(pair);
      imageAssets.add(row.media_asset_id);
    } else {
      pdfReferences++;
      pdfPairs.add(pair);
      pdfAssets.add(row.media_asset_id);
    }
    const bucket = refsByListing.get(row.listing_id) ?? [];
    bucket.push(row);
    refsByListing.set(row.listing_id, bucket);
  }
  const sourceRowsByListing = new Map<string, Row[]>();
  for (const row of sourceRows) {
    const bucket = sourceRowsByListing.get(row.listing_id) ?? [];
    bucket.push(row);
    sourceRowsByListing.set(row.listing_id, bucket);
  }
  const selected = options.listingIds
    ? options.listingIds.map((id) => listingById.get(id)).filter((row): row is Row => Boolean(row))
    : options.full
    ? listings
    : M09_PILOT_LISTINGS.map((id) => listingById.get(id)).filter((row): row is Row => Boolean(row));
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));
  const limit = options.limit == null ? selected.length : Math.max(0, Math.trunc(options.limit));
  const batch = selected.slice(offset, offset + limit);
  const output: PilotListing[] = [];
  let unresolved = 0;
  for (const source of batch) {
    const id = source.listing_id;
    const category = categoryById.get(source.category_id);
    if (!category || !category.names?.bg || !category.slug) throw new Error(`Selected listing category is unresolved: ${id}`);
    const specifications = (sourceRowsByListing.get(id) ?? []).map((row) => {
      const normalized = valueById.get(row.specification_value_id) ?? null;
      const definition = normalized ? definitionById.get(normalized.definition_id) ?? null : null;
      if (!normalized || !definition || normalized.status !== "normalized") unresolved++;
      return { source: row, normalized, definition };
    });
    const allRefs = refsByListing.get(id) ?? [];
    const refsForListing = [
      ...allRefs.filter((row) => row.reference_kind === "image").sort((a, b) => Number(a.source_order ?? 0) - Number(b.source_order ?? 0)),
      ...allRefs.filter((row) => row.reference_kind === "pdf"),
    ];
    const media: PilotListing["media"] = [];
    const seen = new Set<string>();
    for (const reference of refsForListing) {
      if (seen.has(reference.media_asset_id)) continue;
      if (options.mediaKeys && !options.mediaKeys.has(`${id}:${reference.media_asset_id}`)) continue;
      const asset = assetById.get(reference.media_asset_id);
      if (!asset?.archive_path) { unresolved++; continue; }
      seen.add(reference.media_asset_id);
      media.push({ reference, asset, bytes: options.metadataOnly ? Buffer.alloc(0) : await readZipEntry(asset.archive_path) });
    }
    if (!media.some((item) => item.reference.reference_kind === "image")) unresolved++;
    output.push({ source, category, specifications, media });
  }
  const sourceMedia: M09SourceMediaSummary = {
    imageReferences,
    distinctImageListingAssetPairs: imagePairs.size,
    duplicateImageReferencesWithinListing: imageReferences - imagePairs.size,
    uniqueImageAssets: imageAssets.size,
    pdfReferences,
    distinctPdfListingAssetPairs: pdfPairs.size,
    duplicatePdfReferencesWithinListing: pdfReferences - pdfPairs.size,
    uniquePdfAssets: pdfAssets.size,
  };
  return { listings: output, unresolved, total: selected.length, categories, sourceMedia };
}
