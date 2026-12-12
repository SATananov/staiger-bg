# Phase 08.5 targeted correction round

## Scope and architecture

This correction round adds the forward-only migration `20261212000600_phase085_final_corrections.sql`. It leaves the previously accepted Phase 04–08.5 migrations unchanged. The migration enforces Owner-only initial `public_intended` classification, consistent available-original PDF checks, authorization-scoped association counts/details, exact-version retirement, and true insertion timestamps for central document versions. It preserves soft retirement and file identity; it never deletes Storage objects.

The central library distinguishes newest recorded versions from newest successfully stored versions. Only the recorded original PDF in a ready/review state with `ingest_recovery_status=ready`, non-rejected review state, and the expected bucket is available for preview, download or association. Machine and offering association paths both enforce that predicate. Editors continue to manage only their own permitted draft document families; Owner-only content remains Owner-only.

Metadata updates are partial patches. Omitted localized title/description keys and omitted maker/model actions preserve stored values. Category applicability is unchanged when its selection marker is absent and can be explicitly cleared with an empty selection. Invalid category IDs are rejected in the server action; database updates remain atomic and validate referenced rows. Published-reference metadata remains blocked pending Phase 08.7.

## Findings resolution

| Finding | Resolution |
| --- | --- |
| F085-01 | Retirement checks and retires only the named failed version. An earlier ready version and its associations remain available. Recovery and retirement use family then asset locks. The local two-session race exercised failed-status recording against retirement; the original row remained and ended in a valid failed/retired state. |
| F085-02 | The database trigger limits initial `public_intended` classification to Owner. Existing version additions inherit the family classification. Library association counts and detail rows use role- and publication-scoped predicates. |
| F085-03 | The UI labels latest recorded and latest available versions separately, displays version-specific status, and requires a user to select among available versions. Preview, download, machine association and offering association share the server-side availability rule. No version is promoted or published automatically. |
| F085-04 | Missing metadata fields are omitted from the server patch; explicit clear actions are separate. Missing category selectors are a no-op, invalid IDs fail closed, and the SQL matrix checks atomic rollback. |
| F085-05 | The library includes a language filter, scoped list/detail errors, searchable and paginated draft machine/offering selectors, version-specific association labels, and upload-existing-family fields limited to the data persisted for a new version. |
| F084-05 | Covered by the retained Phase 05 test `PDF cancellation is honored and successful validation preserves original bytes` in `tests/phase05/media.test.mts`. It asserts returned and input bytes are unchanged, the returned SHA-256 matches the original, and cancellation is honored. This corrects the earlier report that the case was missing. |

## Acceptance boundaries

The database runner uses a disposable local PostgreSQL container with the complete Phase 04–08.5 migration chain and synthetic fixtures. The SQL matrix is actual PostgreSQL execution; the TypeScript suite is source-level regression coverage. The retained race log comes from two independent PostgreSQL sessions. None of these exercises the Supabase Storage API, PostgREST, GoTrue-issued MFA, or an authenticated browser session. `npm run check:routes` is a rendered-route acceptance check, not browser acceptance.

No OCR execution or malware scanning is claimed. Document ingestion retains the source PDF and validation limits; the existing PDF test specifically covers cancellation and byte preservation. CPU/memory hard isolation and comprehensive active-content detection remain outside the evidence established by this round.

## Correction-round execution evidence

Final targeted run: `20261211_085_correction_round_11-final-migration-chain.log` applied the complete synthetic Phase 04–08.5 sequence, including migration `20261212000600`. `20261211_085_correction_round_11-p084-database.log` passed the Phase 08.1 authorization base matrix and Phase 08.4 acceptance/correction SQL files. `20261211_085_correction_round_11-p085-database.log` passed the Phase 08.5 base and targeted correction matrices. The two-session PostgreSQL race passed in `20261211_085_recovery_retirement_race_03.log`; both operations completed and the source record ended in `failed/source_outcome_unknown/retired`.

`20261211_085_correction_round_14-phase08.log` reports 48/48 Phase 08 source/regression tests passed. `20261211_085_correction_round_12-typecheck.log` passed; `20261211_085_correction_round_16-lint.log` passed with no ESLint warnings. Standard production build passed in `20261211_085_correction_round_15-standard-build.log`. Rendered-route acceptance passed in `20261211_085_correction_round_15-rendered-routes.log` (150 rendered HTML pages). Earlier failed attempts from the correction process remain retained as separate raw logs.
