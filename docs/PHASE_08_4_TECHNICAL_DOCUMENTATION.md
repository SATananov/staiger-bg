# Phase 08.4 — Technical Documentation

## Scope

Phase 08.4 adds a private, versioned technical-document library for machine dossiers and linked rental or sale offerings. It does not publish documents or revise published catalog content. Those workflows remain assigned to Phase 08.7.

## Data model and associations

- `technical_document_families` stores a document's classification, language, localized title and description, manufacturer/model applicability, access class, creator, and soft-retirement state.
- `technical_document_versions` stores immutable PDF asset versions and their supersession chain. Existing PDF assets receive one family and one version during backfill. The migration does not copy files or rewrite legacy offering links.
- `machine_documents` links a versioned family to a machine. `listing_documents` continues to link the same underlying media asset to rental or sale offerings. Associations reuse one asset and do not duplicate Storage objects.
- Association, order, version, or shared metadata mutations use the machine aggregate `row_version`, row locks, transactional audit triggers, and soft association retirement. No Storage object is physically deleted.

## File validation and access

Only PDF originals are accepted, with the existing 25 MiB limit. Validation checks the file signature/extension and uses the installed PDF.js parser with an eight-second processing cap, a 500-page cap, bounded page operator-list decoding, and no page rendering. JavaScript actions, open actions, attachments, encrypted documents, malformed/truncated files, and unsupported structures are rejected. This is structural validation, not malware scanning.

Files are stored in private `machine-documents` or `private-documents` buckets. The immutable source path contains machine ID, asset ID, and content SHA-256; uploads do not overwrite existing objects. Download/preview endpoints resolve authorization through the exact machine or offering association and stream the original with `no-store`, `nosniff`, and a sandbox policy. No public media URL is issued.

## Permission matrix

| Operation | Owner | Administrator | Editor |
| --- | --- | --- | --- |
| Upload/attach, order, edit metadata, add versions on draft machine | Yes | Yes, internal documents | Own permitted internal documents on drafts |
| Attach a shared document to a draft offering | Yes | Yes, internal documents | Own permitted internal documents |
| Read/download internal documents | Yes | Yes | Permitted documents on editable drafts |
| Owner-only document metadata or bytes | Yes, AAL2 | No | No |
| Stale upload classification and controlled retirement | Yes, AAL2 | Yes, AAL2 for non-owner-only documents | No |
| Change published document content | Through Phase 08.7 | Through Phase 08.7 | Through Phase 08.7 |

Every operation also requires server-side staff authorization and database AAL2/role checks. Direct table writes are revoked; RLS protects document, association, and media reads. Owner inherits Administrator and Editor business permissions while retaining the Owner-only confidentiality boundary.

## Incomplete operations

The media row and document version are reserved before the Storage request. Unknown Storage outcomes remain explicitly unknown. Owner/Administrator views expose incomplete draft records; after 15 minutes they can be classified, and failed records can be soft-retired while the original Storage object remains untouched. PostgreSQL and Storage are not treated as one distributed transaction.

## Acceptance evidence and limitations

The fresh local SQL runner executes the complete Phase 04–08.4 migration chain in separate synthetic databases for historical deterministic-ID matrices. Historical Phase 08.1 image fixtures were extended with the Phase 08.3-required thumbnail metadata. Machine-level associations support audited soft removal; offering-level links are append/reuse operations because the existing Phase 04 `listing_documents` table has no tombstone fields. No hard offering-link deletion is exposed. The retained checks exercise SQL/RLS/RPC behavior and synthetic JWT claims, not GoTrue MFA, PostgREST, or the Storage API.

PDF structure tests use generated ordinary, compressed object-stream, active-content, malformed, and truncated fixtures. The standard Turbopack build and rendered public-route check pass. Authenticated browser acceptance and a real private Storage upload/download/preview remain integrated acceptance obligations. Inline preview is served by a sandboxed endpoint but has not been exercised in an authenticated browser.

## Independent review correction round (2026-12-11)

- Metadata updates now use JSON patch semantics: omitted manufacturer/model fields remain unchanged; explicit `null` or an empty model clears them. The dossier form provides separate unchanged, set, and clear choices.
- Document ordering submits only the rows the actor can manage. The database pairs that order to the existing positions occupied by those rows, leaving hidden Owner-only positions untouched. Owner, Administrator, and Editor paths were exercised with synthetic mixed-access rows.
- Recovery and soft retirement check associations for the target version only. Retiring a failed later version retains its media row, storage key, older version, and active associations; no Storage object is deleted.
- `public_intended` is selectable only by Owner at initial registration. The upload remains in a private bucket with `is_public_approved=false` and draft review status. Metadata visibility changes are rejected pending the Phase 08.7 workflow. A narrow `SECURITY DEFINER` predicate denies unmapped media by default and exposes a public-intended offering reference only when its asset is approved and the listing is published. Offering-only metadata edits are supported and advance the machine aggregate version; published references reject content edits.
- The upload request signal now cancels PDF validation, and the PDF.js loading task is destroyed in `finally`. Validation accepts supported ordinary and compressed object-stream PDFs within the 25 MiB, 500-page, and 8-second limits; it checks parser-reported document actions and attachments, encrypted files, and page operator-list decoding without rendering. These controls are not hard process CPU/memory isolation, comprehensive active-content detection, or malware scanning. The original buffer is not transferred to PDF.js, and SHA-256 is calculated from the original bytes.

The final disposable PostgreSQL run applied the complete Phase 04–08.4 migration sequence, then executed the Phase 08.1 and Phase 08.4 SQL matrices plus the targeted F084 correction matrix. This uses synthetic JWT claims and PostgreSQL; it is not GoTrue/MFA, PostgREST, Storage API, or authenticated-browser acceptance. The actual generated-PDF processing and original-byte checks ran in the Phase 05 Node test suite.

`npm audit --omit=dev` reported zero known advisories across 37 production dependencies (including transitive dependencies) on 2026-12-11. The installed `pdfjs-dist` remains exactly 6.5.438; no dependency or lockfile change was made in this correction round. Audit output is a registry advisory snapshot and does not replace ongoing monitoring.

The integrated obligations remain real GoTrue-issued MFA/AAL2, PostgREST, Storage API, authenticated browser acceptance, and the Phase 08.7 publication/revision workflow. No public document publishing is implemented here.
