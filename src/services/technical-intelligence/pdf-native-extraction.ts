import { getDocument, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";
type PdfTextItem={str:string;transform:number[];width:number;height:number};

export type ExtractedLine = { id: string; text: string; bbox: { x: number; y: number; width: number; height: number } };
export type ExtractedPage = { page: number; text: string; lines: ExtractedLine[] };
export type PdfExtractionResult = { resultClass: "native_text" | "no_native_text"; pages: ExtractedPage[]; textCharacters: number };
export class PdfExtractionError extends Error {
  readonly code: "unsupported_pdf" | "source_changed" | "page_limit" | "text_limit" | "processing_timeout" | "cancelled" | "processing_failed";
  constructor(code: "unsupported_pdf" | "source_changed" | "page_limit" | "text_limit" | "processing_timeout" | "cancelled" | "processing_failed", message: string) { super(message); this.code=code; this.name = "PdfExtractionError"; }
}
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_PAGES = 200;
const MAX_TEXT = 2_000_000;
const MAX_PAGE_TEXT = 100_000;
const MAX_LINES = 3_000;
const TIMEOUT_MS = 20_000;
function errorName(error: unknown): string { return error && typeof error === "object" && "name" in error ? String(error.name) : ""; }
function makeLines(items: PdfTextItem[], page: number): ExtractedLine[] {
  const rows: { y: number; items: { x: number; width: number; height: number; text: string }[] }[] = [];
  for (const item of items) {
    if (!("str" in item) || !item.str) continue;
    const x = Number(item.transform[4]), y = Number(item.transform[5]);
    const height = Math.abs(Number(item.height)) || Math.abs(Number(item.transform[3])) || 0;
    const width = Math.max(0, Number(item.width) || 0);
    let row = rows.find(candidate => Math.abs(candidate.y - y) <= Math.max(2, height * 0.35));
    if (!row) { row = { y, items: [] }; rows.push(row); }
    row.items.push({ x, width, height, text: item.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.flatMap((row, index) => {
    row.items.sort((a, b) => a.x - b.x);
    let text = "", right = Number.NEGATIVE_INFINITY, minX = Number.POSITIVE_INFINITY, maxX = 0;
    for (const item of row.items) {
      if (text && item.x - right > 2.5) text += " ";
      text += item.text; right = Math.max(right, item.x + item.width); minX = Math.min(minX, item.x); maxX = Math.max(maxX, item.x + item.width);
    }
    text = text.trim();
    if (!text) return [];
    return [{ id: `p${page}-l${index + 1}`, text, bbox: { x: Math.round(minX * 100) / 100, y: Math.round(row.y * 100) / 100, width: Math.round((maxX - minX) * 100) / 100, height: Math.round(Math.max(...row.items.map(i => i.height)) * 100) / 100 } }];
  });
}
/** Extracts embedded text only. It never renders pages, runs document actions, follows links, or performs OCR. */
export async function extractPdfNativeText(bytes: Uint8Array, signal?: AbortSignal, shouldCancel?: () => Promise<boolean>): Promise<PdfExtractionResult> {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) throw new PdfExtractionError("unsupported_pdf", "PDF size is outside the supported bound.");
  if (signal?.aborted) throw new PdfExtractionError("cancelled", "Extraction was cancelled.");
  const task = getDocument({ data: Uint8Array.from(bytes), useWasm: false, useWorkerFetch: false, disableAutoFetch: true, disableRange: true, disableStream: true, stopAtErrors: true, verbosity: VerbosityLevel.ERRORS });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  let abortHandler: (() => void) | undefined;
  const guard = new Promise<never>((_, reject) => {
    if (signal) { abortHandler = () => reject(new PdfExtractionError("cancelled", "Extraction was cancelled.")); signal.addEventListener("abort", abortHandler, { once: true }); if (signal.aborted) abortHandler(); }
    timeout = setTimeout(() => { timedOut = true; reject(new PdfExtractionError("processing_timeout", "PDF extraction exceeded its time limit.")); }, TIMEOUT_MS);
  });
  try {
    const doc = await Promise.race([task.promise, guard]);
    if (doc.numPages < 1 || doc.numPages > MAX_PAGES) throw new PdfExtractionError("page_limit", "PDF page count is outside the supported bound.");
    const pages: ExtractedPage[] = [];
    let textCharacters = 0;
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      if (signal?.aborted || (shouldCancel && await shouldCancel())) throw new PdfExtractionError("cancelled", "Extraction was cancelled.");
      const page = await Promise.race([doc.getPage(pageNumber), guard]);
      const content = await Promise.race([page.getTextContent({ includeMarkedContent: false }), guard]);
      const lines = makeLines(content.items as PdfTextItem[], pageNumber);
      if (lines.length > MAX_LINES) throw new PdfExtractionError("text_limit", "A page exceeds the supported line count.");
      const text = lines.map(line => line.text).join("\n");
      if (text.length > MAX_PAGE_TEXT) throw new PdfExtractionError("text_limit", "A page exceeds the supported text bound.");
      textCharacters += text.length;
      if (textCharacters > MAX_TEXT) throw new PdfExtractionError("text_limit", "PDF exceeds the supported total text bound.");
      pages.push({ page: pageNumber, text, lines });
      page.cleanup();
    }
    return { resultClass: pages.some(page => page.text.trim()) ? "native_text" : "no_native_text", pages, textCharacters };
  } catch (error) {
    if (error instanceof PdfExtractionError) throw error;
    if (signal?.aborted) throw new PdfExtractionError("cancelled", "Extraction was cancelled.");
    if (timedOut) throw new PdfExtractionError("processing_timeout", "PDF extraction exceeded its time limit.");
    const name = errorName(error);
    if (name === "PasswordException" || name === "InvalidPDFException" || name === "FormatError") throw new PdfExtractionError("unsupported_pdf", "PDF is encrypted, damaged, or unsupported.");
    throw new PdfExtractionError("processing_failed", "PDF extraction failed.");
  } finally {
    if (timeout) clearTimeout(timeout);
    if (signal && abortHandler) signal.removeEventListener("abort", abortHandler);
    await task.destroy().catch(() => undefined);
  }
}
