import assert from "node:assert/strict";
import { test } from "node:test";
import { deflateSync } from "node:zlib";
import sharp from "sharp";
import { generateImageDerivatives } from "../../src/services/media/image-processing.ts";
import { derivativeObjectAddress, sourceObjectAddress } from "../../src/services/media/object-path.ts";
import { getAuthorizedDocumentUrl, getControlledMediaUrl, getMachineGallery, ingestMedia, MediaProcessingError, selectMainImage } from "../../src/services/media/service.ts";
import { MediaValidationError, validateMediaFile } from "../../src/services/media/validation.ts";
import type { MediaAssetRecord, MediaServices } from "../../src/services/media/types.ts";

const entityId = "d6f1c493-6710-4b9f-81fd-2a7a8382c141";
const uuid2 = "f1e2d3c4-b5a6-4789-8abc-0123456789ab";

async function jpeg(width = 64, height = 32): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: { r: 210, g: 25, b: 35 } } })
    .jpeg({ quality: 90 }).toBuffer();
}

async function orientedJpeg(): Promise<Buffer> {
  return sharp({ create: { width: 80, height: 40, channels: 3, background: { r: 220, g: 20, b: 35 } } })
    .jpeg({ quality: 90 }).withMetadata({ orientation: 6 }).toBuffer();
}

async function transparentPng(): Promise<Buffer> {
  return sharp({ create: { width: 48, height: 24, channels: 4, background: { r: 210, g: 25, b: 35, alpha: 0.6 } } })
    .png().toBuffer();
}

function safePdf(): Buffer {
  const parts = [
    "%PDF-1.4\n",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >> endobj\n",
  ];
  const offsets = [0];
  let length = Buffer.byteLength(parts[0]!);
  for (const part of parts.slice(1)) { offsets.push(length); length += Buffer.byteLength(part); }
  const xrefOffset = length;
  const xref = `xref\n0 4\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(parts.join("") + xref, "latin1");
}

function compressedObjectStreamPdf(includeJavaScript = false): Buffer {
  const catalog = `<< /Type /Catalog /Pages 2 0 R${includeJavaScript ? " /OpenAction << /S /JavaScript /JS (app.alert\('blocked'\)) >>" : ""} >>`;
  const objects = [
    catalog,
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R >>",
  ];
  let objectBody = "";
  const objectOffsets: number[] = [];
  for (const object of objects) { objectOffsets.push(Buffer.byteLength(objectBody)); objectBody += `${object}\n`; }
  const objectHeader = objects.map((_, index) => `${index + 1} ${objectOffsets[index]}`).join(" ") + " ";
  const objectStream = deflateSync(Buffer.from(objectHeader + objectBody, "latin1"));
  const contentStream = deflateSync(Buffer.from("BT ET", "latin1"));
  const chunks: Buffer[] = [Buffer.from("%PDF-1.7\n", "latin1")];
  const offsets = new Array<number>(7).fill(0);
  offsets[4] = Buffer.concat(chunks).length;
  chunks.push(Buffer.from(`4 0 obj << /Type /ObjStm /N 3 /First ${Buffer.byteLength(objectHeader)} /Filter /FlateDecode /Length ${objectStream.length} >>\nstream\n`, "latin1"), objectStream, Buffer.from("\nendstream\nendobj\n", "latin1"));
  offsets[5] = Buffer.concat(chunks).length;
  chunks.push(Buffer.from(`5 0 obj << /Length ${contentStream.length} /Filter /FlateDecode >>\nstream\n`, "latin1"), contentStream, Buffer.from("\nendstream\nendobj\n", "latin1"));
  const xrefOffset = Buffer.concat(chunks).length;
  offsets[6] = xrefOffset;
  const xref = Buffer.alloc(7 * 7);
  const entry = (index: number, type: number, field: number, generation: number) => {
    const base = index * 7; xref[base] = type; xref.writeUInt32BE(field, base + 1); xref.writeUInt16BE(generation, base + 5);
  };
  entry(0, 0, 0, 65535);
  entry(1, 2, 4, 0); entry(2, 2, 4, 1); entry(3, 2, 4, 2);
  entry(4, 1, offsets[4]!, 0); entry(5, 1, offsets[5]!, 0); entry(6, 1, offsets[6]!, 0);
  chunks.push(Buffer.from(`6 0 obj << /Type /XRef /Size 7 /Root 1 0 R /W [1 4 2] /Length ${xref.length} >>\nstream\n`, "latin1"), xref, Buffer.from(`\nendstream\nendobj\nstartxref\n${xrefOffset}\n%%EOF\n`, "latin1"));
  return Buffer.concat(chunks);
}

function memoryServices() {
  const objects = new Map<string, Buffer>();
  const rows = new Map<string, MediaAssetRecord>();
  const statuses = new Map<string, string>();
  const recoveryStatuses = new Map<string, string>();
  const calls: string[] = [];
  let failDerivativePut = false;
  let failSourceAfterStore = false;
  let failFirstMetadata = false;
  let mainImageCalls: Array<string | number> = [];
  const services: MediaServices = {
    storage: {
      async put(input) {
        calls.push(`put:${input.bucket}:${input.key}`);
        if (failDerivativePut && input.key.includes("/main-")) throw new Error("synthetic derivative failure");
        if (objects.has(`${input.bucket}/${input.key}`)) throw new Error("duplicate object");
        objects.set(`${input.bucket}/${input.key}`, Buffer.from(input.bytes));
        if (failSourceAfterStore && input.bucket === "media-originals") throw new Error("synthetic ambiguous source upload response");
      },
      async remove(object) { calls.push(`remove:${object.bucket}/${object.key}`); objects.delete(`${object.bucket}/${object.key}`); },
      async createSignedReadUrl(object, expires) { calls.push(`sign:${expires}`); return `https://storage.invalid/${object.bucket}/${object.key}?expires=${expires}`; },
    },
    repository: {
      async createAsset(row) {
        calls.push(`metadata:${row.variant}`);
        if (failFirstMetadata) { failFirstMetadata = false; throw new Error("synthetic metadata failure"); }
        rows.set(row.id, row);
      },
      async setProcessingStatus(id, status) { statuses.set(id, status); calls.push(`status:${status}`); },
      async setIngestRecoveryStatus(id, status) {
        recoveryStatuses.set(id, status);
        const row = rows.get(id);
        if (row) rows.set(id, { ...row, ingestRecoveryStatus: status });
        calls.push(`recovery:${status}`);
      },
      async findApprovedDerivative(id, variant) {
        return [...rows.values()].find((row) => row.originalAssetId === id && row.variant === variant && row.isPublicApproved) ?? null;
      },
      async findAuthorizedDocument() { return null; },
      async getMachineGallery() { return []; },
      async setMainImage(machine, media, expectedVersion) { mainImageCalls = [machine, media, expectedVersion]; },
    },
  };
  return {
    services, objects, rows, statuses, recoveryStatuses, calls,
    failDerivative: () => { failDerivativePut = true; },
    failSourceAfterStore: () => { failSourceAfterStore = true; },
    failMetadata: () => { failFirstMetadata = true; },
    mainImageCalls: () => mainImageCalls,
  };
}

test("validates JPEG, PNG, and WebP from bytes; ignores a generic browser MIME", async () => {
  const jpegBytes = await jpeg();
  const pngBytes = await transparentPng();
  const webpBytes = await sharp(jpegBytes).webp().toBuffer();
  assert.equal((await validateMediaFile({ bytes: jpegBytes, originalFilename: "a.jpg", declaredMimeType: "application/octet-stream", mediaKind: "image" })).mimeType, "image/jpeg");
  assert.equal((await validateMediaFile({ bytes: pngBytes, originalFilename: "a.png", declaredMimeType: "image/png", mediaKind: "image" })).mimeType, "image/png");
  assert.equal((await validateMediaFile({ bytes: webpBytes, originalFilename: "a.webp", declaredMimeType: "image/webp", mediaKind: "image" })).mimeType, "image/webp");
});

test("rejects corrupted, mismatched, unsupported, oversized, oversized-dimension and unsafe files", async () => {
  await assert.rejects(() => validateMediaFile({ bytes: Buffer.from([0xff, 0xd8, 0xff, 0, 1]), originalFilename: "bad.jpg", mediaKind: "image" }), MediaValidationError);
  await assert.rejects(() => validateMediaFile({ bytes: awaitlessPng(), originalFilename: "bad.jpg", mediaKind: "image" }), MediaValidationError);
  await assert.rejects(() => validateMediaFile({ bytes: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>", "utf8"), originalFilename: "x.svg", mediaKind: "image" }), MediaValidationError);
  await assert.rejects(() => validateMediaFile({ bytes: Buffer.alloc(20 * 1024 * 1024 + 1), originalFilename: "large.jpg", mediaKind: "image" }), MediaValidationError);
  const huge = await sharp({ create: { width: 8000, height: 6000, channels: 3, background: "red" } }).png().toBuffer();
  await assert.rejects(() => validateMediaFile({ bytes: huge, originalFilename: "huge.png", mediaKind: "image" }), MediaValidationError);
  const good = await jpeg();
  await assert.rejects(() => validateMediaFile({ bytes: good, originalFilename: "..\\unsafe.jpg", mediaKind: "image" }), MediaValidationError);
  await assert.rejects(() => validateMediaFile({ bytes: good, originalFilename: "a.jpg", declaredMimeType: "image/png", mediaKind: "image" }), MediaValidationError);
});

function awaitlessPng(): Buffer {
  return Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4, 5]);
}

test("accepts ordinary and compressed object-stream PDFs; rejects active, malformed, and truncated PDFs", async () => {
  const bytes = safePdf();
  assert.equal((await validateMediaFile({ bytes, originalFilename: "manual.pdf", declaredMimeType: "application/pdf", mediaKind: "document" })).mimeType, "application/pdf");
  const compressed = compressedObjectStreamPdf();
  assert.equal((await validateMediaFile({ bytes: compressed, originalFilename: "compressed-manual.pdf", declaredMimeType: "application/pdf", mediaKind: "document" })).mimeType, "application/pdf");
  for (const bad of [
    compressedObjectStreamPdf(true),
    Buffer.from("%PDF-1.4\nstream\nsecret\nendstream %%EOF"),
    Buffer.from("%PDF-1.4\ntruncated"),
  ]) await assert.rejects(() => validateMediaFile({ bytes: bad, originalFilename: "bad.pdf", mediaKind: "document" }), MediaValidationError);
});

test("PDF cancellation is honored and successful validation preserves original bytes", async () => {
  const { validatePdfStructure } = await import("../../src/services/media/pdf-validation.ts");
  const original = safePdf();
  const before = Buffer.from(original);
  const result = await validateMediaFile({ bytes: original, originalFilename: "preserved.pdf", mediaKind: "document" });
  assert.deepEqual(result.bytes, before);
  assert.deepEqual(original, before);
  assert.equal(result.sha256, (await import("../../src/services/media/object-path.ts")).sha256(before));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => validatePdfStructure(original, controller.signal), /cancelled/i);
  const inFlightController = new AbortController();
  const inFlightValidation = validatePdfStructure(original, inFlightController.signal);
  inFlightController.abort();
  await assert.rejects(() => inFlightValidation, /cancelled/i);
});
test("makes deterministic 4:3 WebP derivatives, rotates EXIF, preserves alpha, and does not watermark pixels", async () => {
  const input = await orientedJpeg();
  const metadata = await sharp(input).metadata();
  assert.equal(metadata.orientation, 6);
  const validated = await validateMediaFile({ bytes: input, originalFilename: "orient.jpg", mediaKind: "image" });
  const [main, thumbnail] = await generateImageDerivatives(validated);
  assert.deepEqual([main.width, main.height], [1600, 1200]);
  assert.deepEqual([thumbnail.width, thumbnail.height], [400, 300]);
  assert.equal((await sharp(main.bytes).metadata()).orientation, undefined);
  assert.equal((await sharp(main.bytes).metadata()).format, "webp");
  const pixels = await sharp(main.bytes).raw().toBuffer({ resolveWithObject: true });
  const redAt = (x: number) => {
    const offset = (600 * pixels.info.width + x) * pixels.info.channels;
    return pixels.data[offset]! > 150 && pixels.data[offset + 1]! < 80;
  };
  assert.equal(redAt(400), false);
  assert.equal(redAt(700), true);

  const alphaFile = await validateMediaFile({ bytes: await transparentPng(), originalFilename: "cutout.png", mediaKind: "image" });
  const [transparentMain] = await generateImageDerivatives(alphaFile);
  assert.equal((await sharp(transparentMain.bytes).metadata()).hasAlpha, true);
  const alphaStats = await sharp(transparentMain.bytes).extract({ left: 790, top: 590, width: 20, height: 20 }).stats();
  assert.ok(alphaStats.channels[3]!.max < 255);
});

test("uses UUID/hash object paths without filenames and rejects path traversal identifiers", () => {
  const digest = "a".repeat(64);
  const address = sourceObjectAddress("image", entityId, uuid2, digest, "jpg");
  assert.equal(address.bucket, "media-originals");
  assert.equal(address.key, `${entityId}/${uuid2}/${digest}.jpg`);
  assert.equal(derivativeObjectAddress("image", entityId, uuid2, entityId, digest, "main").bucket, "machine-images");
  assert.doesNotThrow(() => sourceObjectAddress("private_document", entityId, uuid2, digest, "pdf"));
  assert.throws(() => sourceObjectAddress("image", "../bad", uuid2, digest, "jpg"));
});

test("ingest preserves original bytes/provenance and leaves derivatives unpublished for review", async () => {
  const fake = memoryServices();
  const original = await jpeg();
  const result = await ingestMedia({
    services: fake.services, entityId, mediaKind: "image", bytes: original, originalFilename: "loader.jpg",
    declaredMimeType: "image/jpeg", provenance: { source: "synthetic-test", reference: "fixture-01" },
  });
  assert.equal(fake.objects.size, 3);
  assert.equal(fake.objects.get(`${result.source.object.bucket}/${result.source.object.key}`)!.compare(original), 0);
  assert.equal(result.source.sha256, (await validateMediaFile({ bytes: original, originalFilename: "loader.jpg", mediaKind: "image" })).sha256);
  assert.equal(result.derivatives.length, 2);
  assert.ok(result.derivatives.every((row) => !row.isPublicApproved && row.reviewStatus === "draft"));
  assert.equal(fake.statuses.get(result.source.id), "review");
  assert.equal(fake.recoveryStatuses.get(result.source.id), "ready");
  assert.ok(fake.calls.indexOf("metadata:original") < fake.calls.findIndex((call) => call.startsWith("put:media-originals:")));
  assert.ok(fake.rows.get(result.source.id)?.provenance.reference === "fixture-01");
});

test("reserves image recovery metadata before Storage and preserves the original through derivative failure", async () => {
  const fixture = await jpeg();
  const metadataFailure = memoryServices();
  metadataFailure.failMetadata();
  await assert.rejects(
    () => ingestMedia({ services: metadataFailure.services, entityId, mediaKind: "image", bytes: fixture, originalFilename: "asset.jpg", provenance: {} }),
    (error: unknown) => error instanceof MediaProcessingError && error.originalPreserved === false && error.reconciliationRequired && Boolean(error.assetId),
  );
  assert.equal(metadataFailure.objects.size, 0);
  assert.equal(metadataFailure.calls.some((call) => call.startsWith("put:")), false);
  assert.equal(metadataFailure.calls.some((call) => call.startsWith("remove:")), false);

  const ambiguousUpload = memoryServices();
  ambiguousUpload.failSourceAfterStore();
  await assert.rejects(
    () => ingestMedia({ services: ambiguousUpload.services, entityId, mediaKind: "image", bytes: fixture, originalFilename: "ambiguous.jpg", provenance: {} }),
    (error: unknown) => error instanceof MediaProcessingError && error.originalPreserved === null && error.reconciliationRequired && error.recoveryStatus === "source_outcome_unknown" && Boolean(error.assetId),
  );
  assert.equal(ambiguousUpload.objects.size, 1);
  assert.equal(ambiguousUpload.recoveryStatuses.get([...ambiguousUpload.rows.keys()][0]!), "source_outcome_unknown");

  const derivativeFailure = memoryServices();
  derivativeFailure.failDerivative();
  await assert.rejects(
    () => ingestMedia({ services: derivativeFailure.services, entityId, mediaKind: "image", bytes: fixture, originalFilename: "asset.jpg", provenance: {} }),
    (error: unknown) => error instanceof MediaProcessingError && error.originalPreserved,
  );
  assert.equal(derivativeFailure.objects.size, 1);
  assert.ok([...derivativeFailure.rows.values()].some((row) => row.variant === "original"));
  assert.ok([...derivativeFailure.statuses.values()].includes("failed"));
  assert.ok([...derivativeFailure.recoveryStatuses.values()].includes("derivatives_incomplete"));
  assert.ok([...derivativeFailure.rows.values()].some((row) => row.variant === "thumbnail" || row.variant === "main"));
});

test("controlled retrieval signs only approved ready derivatives and uses short expiry", async () => {
  const fake = memoryServices();
  const sourceId = uuid2;
  const approved: MediaAssetRecord = {
    id: entityId, originalAssetId: sourceId, mediaKind: "image", variant: "main",
    object: { bucket: "machine-images", key: `${entityId}/${sourceId}/${uuid2}/main-${"a".repeat(64)}.webp` },
    filename: "safe.webp", mimeType: "image/webp", sha256: "a".repeat(64), byteSize: 64,
    width: 1600, height: 1200, provenance: {}, processingStatus: "ready", reviewStatus: "approved", isPublicApproved: true,
  };
  fake.rows.set(approved.id, approved);
  const url = await getControlledMediaUrl({ services: fake.services, assetId: sourceId });
  assert.match(url, /expires=180$/);
  assert.ok(fake.calls.includes("sign:180"));
  const privateRows = memoryServices();
  privateRows.rows.set(approved.id, { ...approved, object: { bucket: "media-originals", key: approved.object.key } });
  await assert.rejects(() => getControlledMediaUrl({ services: privateRows.services, assetId: sourceId }));
});

test("document retrieval requires a verified actor and signs only a permitted private PDF", async () => {
  const fake = memoryServices();
  const doc: MediaAssetRecord = {
    id: entityId, originalAssetId: null, mediaKind: "private_document", variant: "original",
    object: { bucket: "private-documents", key: `${entityId}/${uuid2}/${"b".repeat(64)}.pdf` },
    filename: "contract.pdf", mimeType: "application/pdf", sha256: "b".repeat(64), byteSize: 64,
    width: null, height: null, provenance: {}, processingStatus: "review", reviewStatus: "draft", isPublicApproved: false,
  };
  fake.services.repository.findAuthorizedDocument = async (_assetId, actorId) => actorId === uuid2 ? doc : null;
  await assert.rejects(() => getAuthorizedDocumentUrl({ services: fake.services, assetId: entityId, verifiedActorId: "" }));
  await assert.rejects(() => getAuthorizedDocumentUrl({ services: fake.services, assetId: entityId, verifiedActorId: entityId }));
  const url = await getAuthorizedDocumentUrl({ services: fake.services, assetId: entityId, verifiedActorId: uuid2 });
  assert.match(url, /private-documents/);
  assert.ok(fake.calls.includes("sign:180"));
});

test("gallery is stable and locale-aware; main image selection delegates atomically", async () => {
  const fake = memoryServices();
  const rows = [
    { asset: { id: "b", originalAssetId: null, variant: "original" } as MediaAssetRecord, sortOrder: 1, isMain: false, altText: { "bg-BG": "втора" }, caption: {} },
    { asset: { id: "a", originalAssetId: null, variant: "original" } as MediaAssetRecord, sortOrder: 5, isMain: true, altText: { "bg-BG": "основна" }, caption: { "bg-BG": "caption" } },
  ];
  fake.services.repository.getMachineGallery = async () => rows;
  const result = await getMachineGallery({ services: fake.services, machineId: entityId, locale: "bg-BG" });
  assert.deepEqual(result.map((row) => row.assetId), ["a", "b"]);
  assert.equal(result[0]!.altText, "основна");
  assert.equal(result[0]!.caption, "caption");
  await selectMainImage(fake.services, entityId, uuid2, 9);
  assert.deepEqual(fake.mainImageCalls(), [entityId, uuid2, 9]);
});
