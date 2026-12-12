# PHASE 08.5 — Central Document Library

## Implementation

Phase 08.5 adds an administrative central document library over the accepted Phase 08.4 document family, immutable version, media asset, machine association, offering association, and recovery structures. It does not create another file repository. The only new migration is `20261212000500_phase085_document_library.sql`; previously accepted migrations remain unchanged.

The library provides authorized database-backed search, category/manufacturer/model/classification/access/processing filters, sorting, pagination, localized metadata, version and association counts, and explicit empty/unavailable states. Applicability uses the existing `manufacturers` foreign key, `categories` foreign key, and existing `applicable_model` text field. The model value remains descriptive text because no manufacturer-model identity entity exists in the accepted schema.

PDF originals are uploaded independently of machine associations through the existing Phase 08.4 validation and Storage adapter. Original filename, bytes, SHA-256, provenance, immutable version identity, and incomplete-ingest status are retained. New uploads remain private and unpublished. Additional versions are append-only; existing associations are not silently moved to them. Listing/offering associations may be explicitly and softly withdrawn while preserving history and shared assets.

The library exposes version-scoped download/preview authorization, family history, recovery classification, controlled retirement of eligible failed unreferenced assets, archive/restore, and applicability metadata. Published machine/offering references block metadata changes until the Phase 08.7 reviewed revision workflow. The UI now states this instead of presenting a metadata form that cannot succeed.

## Authorization matrix

All protected operations require an authenticated staff session with AAL2. Database functions and RLS enforce the boundary; page visibility is not the security control.

| Operation | Owner | Administrator | Editor |
| --- | --- | --- | --- |
| Internal/public-intended document read and search | All authorized | Operational scope | Own family or eligible managed draft association |
| Owner-only document, version, recovery, association, and count visibility | Yes | No | No |
| Create internal/public-intended family and immutable PDF version | Yes | Yes | Yes, for own draft family |
| Manage family metadata and categories | Yes | Yes, except owner-only | Own family while no published reference exists |
| Add immutable version | Yes | Yes, except owner-only | Own manageable family |
| Associate with machine/offering | Yes | Yes, except owner-only | Only within permitted own/managed draft scope enforced by the existing association functions |
| Withdraw offering/machine associations | Yes | Yes | Only within the existing Editor draft/ownership boundary |
| Archive and restore a family | Yes | Yes, subject to database lifecycle checks | No |
| Classify stale recovery or retire eligible failed unreferenced version | Yes | Yes, except owner-only | No |
| Publish public-intended content or replace a published version | Reserved for Phase 08.7 approval workflow | No publication | No publication |

An Owner can independently operate the business document workflow while remaining subject to AAL2, lifecycle validation, audit, file validation, and published-content protection.

## Acceptance evidence

The complete synthetic Phase 04–08.5 PostgreSQL migration chain and seven isolated database acceptance groups passed on disposable local PostgreSQL. The groups cover Phase 08.1, the correction matrix including CORR-DB-09, Phase 08.2/F082, Phase 08.2 Editor preservation, Phase 08.3/F083, Phase 08.4/F084, and Phase 08.5. A separate two-session PostgreSQL family-version race passed with one commit and one stale-version rejection.

Phase 05, Phase 06, Phase 07, and Phase 08 source/regression suites, TypeScript typecheck, lint, standard Turbopack production build, and rendered-route acceptance passed. Raw logs are retained under `evidence/phase085-acceptance/` with the `20261211_085_final_03`, `20261211_085_typecheck_lint_tests_final3`, `20261211_085_phase08_final3`, and `20261211_085_family_race_final_03` prefixes.

The SQL tests use synthetic JWT claim context and the minimal local Auth/Storage compatibility bootstrap. They are actual local PostgreSQL execution, not a GoTrue, PostgREST, Storage API, or authenticated-browser acceptance.

## M09 compatibility and limitations

The immutable M09 archive was not read for import, modified, or submitted to M10. The central library can preserve the accepted seven unique PDF originals/nine references/shared associations, original digest and provenance through the existing compatible structures, but this phase does not perform legacy mapping or import.

Outstanding integrated acceptance: real GoTrue-issued authentication and MFA/AAL2, PostgREST, Supabase Storage API behavior, authenticated browser flows, and final integration acceptance. No physical Storage-object verification, malware scanning, comprehensive PDF active-content analysis, OCR/DOCX/XLSX extraction, or distributed transaction between Storage and PostgreSQL is claimed. Extraction and human confirmation belong to Phase 08.6; review, approval, publication, and published-version replacement belong to Phase 08.7; M09 mapping/import belongs to Phase 08.8. No Phase 08.6 work is started here.

## Findings

No P0 or P1 defects were found by the executed local checks. Lint reports one pre-existing unused `index` parameter warning in `src/app/admin/workspace/machines/technical-document-manager.tsx` (P2). Real service integration remains an acceptance obligation rather than a local code test result.
