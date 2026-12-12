# Phase 08.2 — Categories and Dynamic Specifications

## Checkpoint

Implemented in the isolated `codex/phase-08.1` worktree, based on `d23d0b0a8c7ad3c045ba643f953ff1105ba75dbc`. This checkpoint adds category and typed specification administration to the accepted Phase 08.1 dossier foundation. It does not implement Phase 08.7 review/publication workflows and does not import M09 data.

## Functionality

- Added database-backed category and category-specific specification-definition screens. Categories support localized BG, EN, EL and SR names/descriptions, ordering and controlled activation. Administrators and Owners manage definitions; Editors have a read-only global catalog view.
- Added category-driven machine specification editing for text, integer, decimal, boolean, enumerated and compound dimension values. Definitions carry required/optional state, order, allowed values/units and numeric bounds.
- Specification values are validated in server/database code. Empty optional inputs preserve existing values; absent data is not coerced to zero. Compound dimensions preserve component strings and units. Draft completeness is exposed for later publication validation without preventing incomplete drafts.
- Category changes cannot silently discard stored specifications. Inactive categories cannot be assigned to new machines. Referenced categories and definitions have no hard-delete path.
- Definition changes that would reinterpret existing values (key, type, units, allowed enum values or numeric bounds) are rejected while values exist. Activation, required status, display order and localized labels can be managed without rewriting stored values; published usage remains protected by the review workflow.
- Specification saves use the Phase 08.1 aggregate version check and existing version trigger, keep raw values alongside typed values, and write audit/revision evidence. Published machine specification changes remain blocked for the later revision workflow.

## Data architecture and permissions

The forward-only Phase 08.2 migration extends the existing Phase 04 `categories`, `category_translations`, `specification_definitions`, `specification_definition_translations` and `machine_specifications` structures. It does not create duplicate catalog tables or a second aggregate-version trigger. Added definition controls include active/required flags, allowed values/units and range bounds; typed specification support adds enumerations, compound dimensions, units and raw-value retention. A completeness view supports future publication validation.

| Operation | Owner | Administrator | Editor |
| --- | --- | --- | --- |
| List categories and definitions | Read | Read | Read-only |
| Create/edit/activate/order categories and definitions | AAL2 | AAL2 | Denied |
| Change a definition's key, type, units, allowed values or bounds while values exist | Rejected | Rejected | Denied |
| Save machine specifications on an authorized draft | AAL2 | AAL2 | AAL2, draft values only |
| Change category where existing specifications would be lost | Rejected | Rejected | Rejected |
| Change specifications on published content | Rejected pending revision workflow | Rejected pending revision workflow | Rejected |
| Hard-delete referenced catalog or specification records | Denied | Denied | Denied |

Owner retains the inherited Administrator and Editor business permissions. All writes still use the server/database authorization boundary. This does not grant database superuser access or bypass MFA/AAL2, validation, audit or lifecycle controls.

## M09 compatibility

The migration reuses the established typed value structures and preserves raw values, units and compound dimensions. No source archive was re-extracted or modified, no M10 import ran, and no title-derived manufacturer/model was promoted to a confirmed reference. M09 source-key-to-definition, unit-normalization and record-level mappings remain unresolved and must be completed against the accepted source evidence during Phase 08.8. Missing legacy values remain missing; no defaults are invented.

## Changed implementation files

- Added `supabase/migrations/20261211000500_phase082_categories_dynamic_specifications.sql` (forward-only).
- Added `src/app/admin/workspace/categories/actions.ts` and `src/app/admin/workspace/categories/page.tsx`.
- Added `src/app/admin/workspace/machines/specification-form.tsx`.
- Extended the Phase 08.1 dossier actions and machine detail/list pages to load and save category specifications; removed two unused local variables during final lint cleanup.
- Updated `src/lib/admin/phase07-navigation.ts` to describe the now-available category module.
- Added `tests/phase08/categories-specifications.test.mts`, `tests/phase08/database-phase082-acceptance.sql`, `tests/phase08/database-phase082-specification-race.ps1` and the focused `tests/phase08/database-phase082-editor-preservation.sql`.
- Added raw Phase 08.2 execution evidence under `evidence/phase082-local-acceptance/`. All pre-existing Phase 08.1 implementation and evidence paths remain present.

## Acceptance evidence

All database execution was local against disposable PostgreSQL 17.12 databases with the complete Phase 04–08.2 migration sequence and synthetic fixtures. JWT role/AAL claims were simulated; minimal Auth/Storage compatibility stubs were used. This is database execution, not GoTrue MFA, PostgREST, Storage API or authenticated browser integration acceptance.

| Check | Result | Retained evidence |
| --- | --- | --- |
| Phase 08 source tests | 12 passed, 0 failed | `evidence/phase082-local-acceptance/source-phase08-final-cleanup.log` |
| Phase 07 regression | 6 passed, 0 failed | `evidence/phase082-local-acceptance/source-phase07-checkpoint.log` |
| Phase 06 authorization regression | 13 passed, 0 failed | `evidence/phase082-local-acceptance/source-phase06-checkpoint.log` |
| TypeScript typecheck | Passed | `evidence/phase082-local-acceptance/source-typecheck-final-cleanup.log` |
| ESLint | Passed with no warnings after cleanup | `evidence/phase082-local-acceptance/source-lint-final-cleanup.log` |
| Locale parity | Passed: BG/EN/EL/SR | `evidence/phase082-local-acceptance/source-i18n-checkpoint.log` |
| Phase 08.1 original database matrix | DB-01 through DB-14 passed | `evidence/phase082-local-acceptance/phase081-original-matrix-final9.log` |
| Phase 08.1 correction database matrix | CORR-DB-01 through CORR-DB-09 passed; CORR-DB-09 was present in the SQL source and executed, but omitted from the earlier Phase 08.2 checkpoint summary | `evidence/phase082-local-acceptance/phase081-correction-matrix-final10.log` |
| Targeted CORR-DB-09 with Phase 08.2 specification editing | Owner seed plus Editor specification edit and permitted draft edit preserve catalog identity, condition, all sale fields, confidential serial, raw specification value and aggregate version; attempted unit-definition change with values present is rejected; transaction rolled back cleanly | `evidence/phase082-local-acceptance/phase082-corrdb09-spec-preservation-rerun1.log` |
| Phase 08.2 database matrix | DB82-01 through DB82-08 passed, including validation, missing-value preservation, revisions/audit, category safety, authorization and stale-version rejection | `evidence/phase082-local-acceptance/phase082-database-matrix-final9.log` |
| Concurrent specification writes | One commit and one stale-version rejection; final state advanced once | `evidence/phase082-local-acceptance/phase082-specification-concurrency-race-final.log` |
| Full migration sequence | Passed on fresh disposable databases | `evidence/phase082-local-acceptance/phase082_accept_work10-migrations.log` and `phase082_accept_orig9-migrations.log` |
| Standard production build | Passed after detaching the worktree dependency junction and running offline `npm ci`; `package.json` and `package-lock.json` were not changed | `evidence/phase082-local-acceptance/source-build-standard.log`, `dependency-junction-detach.log`, `npm-ci-isolated.log` |
| Rendered-route acceptance | Passed: 150 rendered HTML pages, 12 routes per locale, 4 category routes and 8 rental-first assertions | `evidence/phase082-local-acceptance/rendered-routes-check.log` |

The Phase 08.1 original and correction matrices were run separately because their synthetic fixtures reuse a media identifier for different media types. This keeps both original behavioral matrices intact while applying the same final migration sequence to fresh databases.

The earlier standard build failure caused by the dependency junction is retained at `evidence/phase082-local-acceptance/source-build-checkpoint.log`. The independent worktree install and standard build resolved it without touching the original checkout or changing dependency versions. Full GoTrue/MFA, PostgREST, Storage API and authenticated-browser integration acceptance and the Phase 08.7 publication workflow remain outstanding.

## Findings and readiness

- **P0:** None found in the exercised scope.
- **P1:** None found in local source and database acceptance.
- **P2:** None identified in the focused review. Real provider/API/browser integration acceptance remains outstanding as an integrated acceptance obligation.

Phase 08.2 is ready for checkpoint review and, after separate authorization, Phase 08.3 work. Phase 08.3 has not started. No cloud environment was contacted; no M10 import, migration Apply, commit, push, merge, cherry-pick or deployment occurred.

## Targeted final corrections (F082-01..04)

Added forward-only migration `20261211000600_phase082_targeted_validation_feedback.sql`. Numeric ranges use the definition's explicit base unit and only the explicitly listed compatible conversions (`mm`/`m`, `t`/`kg`, `kPa`/`bar`). Entered numeric and dimension values/units remain unchanged. Unsupported cross-unit pairs and ranges without an explicit base unit are rejected. This is not legacy unit mapping.

Dimension submissions require each supplied component to include both value and unit. Blank pairs remain no-change operations; valid partial component updates preserve other components transactionally. The dossier form now shows required, completed and missing specification counts and names, with separate unavailable feedback; draft completeness does not block saving and publication completeness remains Phase 08.7.

The category RPC rejects published translation and description changes with SQLSTATE 55000. The category screen explains that the attempted change was not applied and needs an approved revision.

Targeted synthetic tests: `tests/phase08/f082-targeted-corrections.test.mts` and the F082-01 through F082-04 cases embedded in `tests/phase08/database-phase082-acceptance.sql`. Correction-round test output is retained separately under `evidence/phase082-local-acceptance/f082-final/`. Database results represent local PostgreSQL SQL execution; source tests are not application/browser acceptance. Real GoTrue/MFA, PostgREST, Storage API and authenticated-browser acceptance remain outstanding.

Final targeted execution on the completed `20261211000100`–`20261211000600` migration sequence:

- Phase 08 source tests: 16 passed (`phase08-source-tests-final.log`).
- Phase 08.2 database matrix and F082-01..04: all DB82-01..08 and F082-01..04 assertions passed (`database-phase082-f082-acceptance-final.log`).
- Phase 08.1 correction database matrix and CORR-DB-09 specification/Editor preservation: passed (`phase081-correction-matrix-final.log`, `phase081-corrdb09-preservation-final.log`).
- Specification concurrency race: one write committed, stale concurrent write rejected (`phase082-specification-concurrency-race-final.log`).
- TypeScript, lint, standard Turbopack production build and rendered-route acceptance: passed (`typecheck-final.log`, `lint-final.log`, `standard-turbopack-build-final.log`, `rendered-route-acceptance-final.log`). Route acceptance checked 150 rendered HTML pages, 12 routes per locale, 4 category routes and 8 rental-first assertions.

The final database tests used a fresh synthetic disposable local PostgreSQL database. The first captured SQL attempt failed because the F082 cases followed the matrix's published-machine assertion; the test ordering was corrected and the complete final run passed. The first CORR-DB-09 invocation lacked its correction fixture; the existing correction matrix seeded it, after which CORR-DB-09 passed. These initial harness failures are retained and are not application defects.
