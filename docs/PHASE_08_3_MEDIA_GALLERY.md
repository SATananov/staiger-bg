# PHASE 08.3 — Images, Galleries & Media Management

## Scope delivered

The machine dossier now supports single and multi-file upload, reuse of authorized image assets, previews, main-image selection, persistent ordering, soft association removal, and localized alt text/captions. Uploads run through the accepted Phase 05 byte validation and derivative pipeline. The source remains immutable; main and thumbnail WebP variants stay private and unpublished pending later review.

Draft image writes use AAL2 database RPCs with aggregate dossier version checks. Published dossiers reject image mutations with an explicit revision-required response. Owners and Administrators may manage any authorized draft image; Editors may upload, inspect and associate only their own images on editable drafts. Direct media and association-table deletes remain revoked. Removing an association preserves the asset and any other references.

Incomplete or failed originals appear in a draft-scoped reconciliation list. Editors see only their own incomplete uploads. Owner/Administrator may mark an unassociated original and derivatives as retired; this tombstones metadata and retains audit history. It does not delete bytes from Storage.

## Migration

Added forward-only migration: `supabase/migrations/20261212000100_phase083_machine_gallery_management.sql`.

It adds image registration and processing-state RPCs, reusable-asset listing and hash lookup, draft-scoped attach/remove/order/main/text operations, signed-preview authorization, incomplete-asset listing, controlled retirement, nonrecursive RLS policies, direct-delete restrictions, and published-state guards for the legacy attach/main RPCs. No previous migration was modified or applied to a remote project.

## Media compatibility and boundaries

- JPEG, PNG and WebP content signatures, size, dimensions and pixel count are validated through the Phase 05 pipeline. Original bytes and SHA-256 are retained; derivatives are WebP.
- GIF and HEIC are reported as unsupported and are not converted. No M09 assets were imported; the immutable M09 archive was not modified. The legacy GIF remains for the Phase 08.8 controlled mapping/exception workflow.
- Duplicate lookup is scoped to the current uploader for Editors and to authorized staff scope for Owner/Administrator; private originals are never returned by the preview route.
- No malware-scanning acceptance is claimed.

## Local acceptance

Source/unit checks passed: Phase 05 10/10, Phase 06 13/13, Phase 07 6/6, Phase 08 21/21. Typecheck and lint passed.

Actual synthetic PostgreSQL execution passed the Phase 08.1 DB-01–DB-14 matrix, the correction matrix including CORR-DB-09, the Phase 08.2 preservation matrix, and Phase 08.3 F083-DB-01–DB-10. The deterministic two-session race committed one same-version main-image update, rejected the competing stale update, and left exactly one main image.

The local image pipeline generated WebP variants from a synthetic PNG while retaining the original bytes and digest. Standard Turbopack production build and rendered-route acceptance passed (150 rendered pages across four locales).

Representative raw logs are under `evidence/phase083-local-acceptance/`:

- `20261211_083_j_database-acceptance.log`
- `20261211_083_j_database-phase083-gallery-acceptance.log`
- `20261211_083_k_database-correction-acceptance.log`
- `20261211_083_k_database-phase082-acceptance.log`
- `20261211_083_k_database-phase082-editor-preservation.log`
- `20261211_083_gallery_concurrency_race.log`
- `20261211_083_test_phase05_final2.log`
- `20261211_083_test_phase06_final2.log`
- `20261211_083_test_phase07_final2.log`
- `20261211_083_test_phase08_final3.log`
- `20261211_083_typecheck_final4.log`
- `20261211_083_lint_final4.log`
- `20261211_083_build_final4.log`
- `20261211_083_rendered_routes_final3.log`

## Outstanding acceptance

The disposable database provides minimal Auth/Storage compatibility stubs only. JWT claim tests simulate AAL2 and do not exercise GoTrue-issued sessions or real MFA. PostgREST, Storage API upload/signing, and authenticated browser acceptance were not run. The upload/preview paths therefore still require integrated local Supabase acceptance before production readiness. Controlled retirement retains objects; storage garbage collection remains a separate reviewed operation.

## Findings and checkpoint

- **P0:** none found in the locally executable scope.
- **P1:** none found in the locally executable scope.
- **P2:** real GoTrue/MFA, PostgREST, Storage API, and authenticated browser acceptance remain outstanding.

No code from Phase 08.4 was started. No cloud environment, M10 import, migration Apply, commit, push, merge, or deploy was performed.

## Targeted final correction architecture

- Editors see and manage only their own image associations. In a mixed-uploader gallery, Editor reordering permutes only their own images across their existing order slots; it does not change another uploader's ordering. Editor removal leaves every other uploader's position untouched. Editors may select their own image as main only if doing so does not replace another uploader's current main. Owner/Administrator retain complete authorized gallery control.
- Gallery association changes advance the machine aggregate version through the existing Phase 08.1 version trigger. Attachment locks the draft machine and then the original media row. Retirement resolves and locks the same original row before checking all references and tombstoning metadata. Storage objects are never deleted.
- Image metadata is reserved in PostgreSQL before a Storage write. The durable recovery field distinguishes upload pending, unconfirmed Storage outcome, preserved original with incomplete derivatives, and completed processing. Ambiguous writes are not reported as either success or failure in Storage; the original is preserved whenever confirmed. There is no distributed transaction between PostgreSQL and Storage. Confirmed failed/orphan records may be retired by Owner/Administrator; retirement tombstones metadata and retains audit history and any Storage bytes.
- Rental and sale offerings inherit the same machine gallery; assets are not copied per offering. An offering-specific presentation association may be added only if a documented requirement emerges. This public offering presentation obligation is assigned to PHASE 08.7 review/publication UX and PHASE 08.9 integrated acceptance; Phase 08.3 does not add offering-media links.
- Gallery styles live in the global stylesheet imported by the locale layout. Private preview failures render an explicit unavailable state; upload responses distinguish a confirmed stored file, an unknown Storage outcome, a stale dossier, and the 200-image gallery limit.
- The approved Phase 05 watermark remains presentation-only. This upload path preserves original pixels and does not apply the watermark to source or derivatives. Image upload remains JPEG/PNG/WebP, 20 MB and 40 megapixels; the gallery accepts at most 200 active associations and its reorder endpoint has the same 200-item cap.

### Final corrections

The Phase 08.3 final correction architecture is recorded in this report: Editor operations on mixed-owner galleries are limited to owned image rows and owned order slots; association and retirement serialize on the original asset row; machine_media mutations advance the aggregate dossier version. Image metadata reservations precede Storage writes and record upload_pending, source_outcome_unknown, source_preserved, derivatives_incomplete, or ready. Owner/Administrator can classify an unassociated queued/processing attempt as unknown after 15 minutes; confirmed failed records can be retired by tombstoning metadata while retaining Storage bytes. No distributed Storage/PostgreSQL atomicity is claimed. Offering presentation inherits the machine gallery and the remaining public rendering obligation is assigned to PHASE 08.7 and integrated PHASE 08.9. The 20 MB, 40 megapixel and 200 active-association/reorder limits are consistent. The existing Phase 05 watermark remains presentation-only and the upload pipeline leaves image pixels unchanged.
