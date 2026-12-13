# PHASE 08.6 — Technical Intelligence

## Locked dependency and capability assessment

### Available native processing

- **PDF text:** existing `pdfjs-dist@6.5.438` is pinned in the lockfile, Apache-2.0 licensed, and supports this workspace's Node `v24.18.0` runtime. It can extract text items and page geometry from text-bearing PDFs. Page item order is not reliable reading order for complex layouts; coordinate-based line reconstruction is deterministic but approximate. Native tables therefore remain flattened line evidence, not reconstructed cells.
- **Scanned PDFs:** no OCR engine, renderer worker, trained data, or model is currently installed. Image-only pages will be recorded as completed with `no_native_text`; no text or candidates will be invented.
- **DOCX/XLSX:** no current document parser is installed. These formats remain classified as unsupported. No external service or script execution is used.
- **Languages:** PDF.js extracts embedded character mappings without language-specific OCR models. It does not infer a document's language or guarantee correct text order/encoding. OCR language coverage is unavailable until an approved OCR engine and local models are added.

### Safety/resource boundary

The existing upload/validation path limits original PDFs to 25 MiB, validates structure/actions, rejects embedded files and encrypted files, and preserves original bytes and SHA-256. The extraction implementation uses in-process PDF.js only, reads a bounded number of pages, caps total extracted text, checks cancellation, and applies an application timeout. These are application-level limits, not hard CPU/memory or OS process isolation. A timeout cannot guarantee that synchronous CPU work is forcibly terminated. No malware scan or comprehensive active-content detection is claimed. Extracted text and excerpts remain untrusted data and are never interpreted as application instructions.

### Dependency proposal — approval required before installation

No dependency is installed in this checkpoint. Proposed offline-only additions for later approval:

| Capability | Exact package/data proposal | License / deployment note |
| --- | --- | --- |
| OCR | `tesseract.js@7.0.0` plus locally bundled `tesseract.js-core` matching its lockfile-resolved version and `tessdata_fast` models `bul`, `eng`, `ell`, `srp_latn` | Package Apache-2.0. Models would be pinned to immutable upstream revision and SHA-256. Tesseract.js can fetch runtime/models from a CDN by default, so configuration must force local paths and block outbound network use. WASM and trained data increase deployment size and worker memory; limit concurrency to one until measured. |
| DOCX | `mammoth@1.13.1` using raw-text extraction, no HTML rendering | BSD-2-Clause. ZIP/XML entry count, expanded-size, nesting, embedded-object and external-relationship limits need to be enforced before parsing. |
| XLSX | `exceljs@4.4.0` for `.xlsx` only; no formula evaluation, macros, external links, or `.xlsm` | MIT. The release is old relative to the current date and has a substantial dependency tree; require dependency/advisory review and a synthetic zip-bomb test before approval. |

This proposal does not authorize installation. The local-processing, no-paid-service policy remains in force. OCR and Office parsing are not represented as implemented until approval, bounded implementation, and local execution tests exist.

## Architecture

Phase 08.6 adds an extraction-operation record tied to immutable document family/version, original asset identity and SHA-256; private per-page evidence; and specification candidates with exact source locators, raw evidence, proposed typed values, explicit applicability, human decisions, immutable decision events, and transactional application through the Phase 08.2 specification RPC. No content is published. Owner-only source material and derivatives remain Owner-only. Candidate evidence is never automatically assigned to every machine associated with a document.

## M09 compatibility boundary

M09's seven original PDFs and nine references remain inventory evidence only. This feature does not read or alter M09, does not re-extract those files, and does not infer model applicability or import mappings. Shared document identity is represented by the existing immutable Phase 08.4/08.5 document version and family tables.
