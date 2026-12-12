import { getDocument, VerbosityLevel } from "pdfjs-dist/legacy/build/pdf.mjs";

export class PdfStructureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfStructureError";
  }
}

const MAX_PAGES = 500;
const MAX_PARSE_TIME_MS = 8_000;
const MAX_IMAGE_PIXELS = 40_000_000;

function nameOf(error: unknown): string {
  return error && typeof error === "object" && "name" in error ? String(error.name) : "";
}

/** Parse bounded PDF structure only. No page is rendered and no document action is executed. */
export async function validatePdfStructure(bytes: Buffer, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw new PdfStructureError("PDF processing was cancelled.");
  const task = getDocument({
    data: Uint8Array.from(bytes),
    useWasm: false,
    useWorkerFetch: false,
    disableAutoFetch: true,
    disableRange: true,
    disableStream: true,
    stopAtErrors: true,
    maxImageSize: MAX_IMAGE_PIXELS,
    verbosity: VerbosityLevel.ERRORS,
  });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  let abortHandler: (() => void) | undefined;
  try {
    const loading = new Promise<never>((_, reject) => {
      if (signal) {
        abortHandler = () => reject(new PdfStructureError("PDF processing was cancelled."));
        signal.addEventListener("abort", abortHandler, { once: true });
        if (signal.aborted) abortHandler();
      }
      timeout = setTimeout(() => {
        timedOut = true;
        reject(new PdfStructureError("PDF processing exceeded the 8-second safety limit."));
      }, MAX_PARSE_TIME_MS);
    });
    const document = await Promise.race([task.promise, loading]);
    if (document.numPages < 1 || document.numPages > MAX_PAGES) {
      throw new PdfStructureError(`PDF must contain between 1 and ${MAX_PAGES} pages.`);
    }
    const [actions, attachments, openAction] = await Promise.race([
      Promise.all([document.getJSActions(), document.getAttachments(), document.getOpenAction()]),
      loading,
    ]);
    if (actions?.size || openAction) throw new PdfStructureError("PDF document actions are not accepted.");
    if (attachments?.size) throw new PdfStructureError("PDF embedded files are not accepted.");

    // Decode each bounded page content stream into an operator list without
    // rendering it. This exercises Flate/object streams and detects damaged pages.
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      const page = await Promise.race([document.getPage(pageNumber), loading]);
      await Promise.race([page.getOperatorList({ intent: "display" }), loading]);
      page.cleanup();
    }
  } catch (error) {
    if (signal?.aborted) throw new PdfStructureError("PDF processing was cancelled.");
    if (error instanceof PdfStructureError) throw error;
    const name = nameOf(error);
    if (name === "PasswordException") throw new PdfStructureError("Encrypted or password-protected PDFs are not supported.");
    if (timedOut) throw new PdfStructureError("PDF processing exceeded the 8-second safety limit.");
    if (process.env.M09_IMPORT_SERVER === "1") {
      console.error("M09 PDF parser runtime diagnostic:", name || typeof error,
        error instanceof Error ? error.stack?.split("\n").slice(0, 3).join(" ") : "unknown error");
    }
    throw new PdfStructureError("PDF is damaged, encrypted, or uses an unsupported structure.");
  } finally {
    if (timeout) clearTimeout(timeout);
    if (signal && abortHandler) signal.removeEventListener("abort", abortHandler);
    await task.destroy().catch(() => undefined);
  }
}
