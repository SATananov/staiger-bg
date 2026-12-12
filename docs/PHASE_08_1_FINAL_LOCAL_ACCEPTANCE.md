# Phase 08.1 — Final local acceptance checkpoint

## Editor draft preservation

Migration `20261211000400_phase081_editor_preserve_machine_values.sql` adds a before-update database guard. For Editor-only identities, it restores the existing catalog number, category, manufacturer, model, identity state and condition from the stored row before the remaining mutation guards run. The Editor can still create an unverified draft with condition `unknown` and edit permitted draft content; the correction does not grant identity or condition management.

The dossier form now shows those identity values as read-only to Editors. An Editor may edit an existing draft offer only while its review/publication state and commercial fields remain in the permitted draft state. Offers with prices, availability, or non-draft states render disabled and are omitted from form submission, preserving them during unrelated machine edits. Owners and Administrators retain the existing offer editor.

`CORR-DB-09` creates a synthetic Owner dossier with an operational condition, manufacturer/model, confidential serial and priced available sale offer. An Editor submits attempted changes to identity and condition while editing the title. PostgreSQL verifies that identity, condition, price, currency, availability and serial remain unchanged while the permitted title edit succeeds.

## Final migration inventory

The fresh acceptance databases applied the compatibility bootstrap, unchanged Phase 04–06 migrations, synthetic pre-migration fixtures, then all four current Phase 08.1 migrations in order:

1. `20261211000100_phase081_machine_dossier.sql`
2. `20261211000200_phase081_review_corrections.sql`
3. `20261211000300_phase081_authorized_dml_versions.sql`
4. `20261211000400_phase081_editor_preserve_machine_values.sql`

No Phase 04–06 migration was edited. This sequence ran only in retained disposable local PostgreSQL databases; nothing was applied to DEV or Production.

## Database regression results

- **Original Phase 08.1 database matrix:** passed on a fresh database with the complete current migration sequence. Its legacy behavioral assertions remain covered: synthetic serial backfill/confidentiality, anonymous read boundary, Owner machine and dual-offer creation, media/document rules, Admin operations and restrictions, Editor draft operations, AAL2, publication/withdrawal, archive/restore, rollback, revisions and audit. The original SQL matrix is `tests/phase08/database-acceptance.sql`.
- **Correction matrix:** nine numbered groups passed (CORR-DB-01 through CORR-DB-09), including F081-01 through F081-04 coverage and the new Editor value-preservation case.
- **Concurrent mutation races:** both passed. Machine dossier writes produced one commit and one stale-version rejection; main-image selection produced one commit, one stale-version rejection and exactly one main image.
- Database execution used actual PostgreSQL, synthetic fixture rows and synthetic JWT/AAL claims. Minimal Auth/Storage compatibility stubs do not represent GoTrue, MFA or Supabase APIs.

### Legacy test interface adaptations

The original SQL matrix was adapted without dropping its authorization or lifecycle assertions:

1. Phase 06 media attach calls now use the Phase 08.1 expected-version wrapper. Positive Owner association, Editor denial, and Owner-only private-document behavior remain tested.
2. Expected machine versions are read from the database, and direct updates advance the child row version, matching the current row-version guards and aggregate version triggers. Stale-write and archive/restore assertions remain covered.
3. Serial writes now declare `serial_action='set'`; unrelated saves use `unchanged`, matching the confidential-data tri-state interface.
4. Direct Administrator serial-table mutation accepts either a permission error or zero affected rows, while still asserting that the confidential value cannot be changed.
5. The Editor update assertion now verifies successful title editing while model and condition are preserved. Editor identity editing was not added.

## Source and regression checks

- `npm run test:phase07`: 6 passed, 0 failed.
- `npm run test:phase08`: 7 passed, 0 failed, including the targeted Editor source regression.
- `npm run typecheck`: passed.
- `npm run lint`: passed.

## Raw execution logs

All final-state logs are retained in `evidence/phase081-final-acceptance/`:

- Migration sequence: `database-migration-final-session.log`, `database-migration-corrections-final-v2-session.log`.
- Original database matrix: `database-acceptance-final.log`, `database-acceptance-final-session.log`.
- Correction matrix: `database-correction-acceptance-final-v2.log`, `database-correction-acceptance-final-v2-session.log`.
- Concurrency setup and races: `database-concurrency-setup-final.log`, `database-machine-race-final-session.log`, `database-media-race-final-session.log`.
- Phase 07, Phase 08, typecheck and lint: `phase07-final-verified.log`, `phase08-final-verified.log`, `typecheck-final-verified.log`, `lint-final-verified.log`.

Failed attempts are also retained where they were not replaced by a later final result: `database-acceptance-final-v2.log` (direct serial-table write returned a permission error, then the test was adapted to accept this stronger denial) and `database-correction-acceptance-final.log` (the Editor test attempted to update a priced offer, which Phase 06 correctly denied; the final test now edits machine content without submitting protected offers). `typecheck-final-final.log` records a TypeScript narrowing failure that was corrected and followed by the passing `typecheck-final-verified.log`.

The first original-matrix attempt, which stopped because an old fixture omitted the new explicit serial action, was overwritten when the final successful output reused `database-acceptance-final.log`. That initial raw failure output is not retained and was not reconstructed. The later failed matrix attempt and final successful matrix log are retained.

## Remaining integrated acceptance obligations

- Real GoTrue-issued Auth/MFA AAL2.
- PostgREST integration.
- Storage API acceptance.
- Authenticated browser acceptance.
- Default Turbopack build acceptance.
- Phase 08.7 application publication workflow.
- Integrated Phase 08.9 acceptance.

No new blocker was found in the targeted local SQL and regression runs. These outstanding integrations have not been claimed as passed.

## Changed implementation files

- `src/app/admin/workspace/machines/[machineId]/page.tsx`
- `src/app/admin/workspace/machines/actions.ts`
- `supabase/migrations/20261211000100_phase081_machine_dossier.sql`
- `supabase/migrations/20261211000200_phase081_review_corrections.sql`
- `supabase/migrations/20261211000300_phase081_authorized_dml_versions.sql`
- `supabase/migrations/20261211000400_phase081_editor_preserve_machine_values.sql`

Test changes are in `tests/phase08/database-acceptance.sql`, `tests/phase08/database-correction-acceptance.sql`, and `tests/phase08/permissions.test.mts`. Other previously changed Phase 08.1 application, migration, test and evidence files remain preserved in the isolated worktree.

## Isolation evidence

- Worktree: `C:\Users\stana\.codex\worktrees\codex\phase-08.1\staiger-bg`
- Branch: `codex/phase-08.1`
- HEAD remains `d23d0b0a8c7ad3c045ba643f953ff1105ba75dbc`.
- Original checkout remains clean on `feature/catalog-management` at the same baseline.
- Both `feature/catalog-management` and protected `feature/administration-panel` refs remain at `d23d0b0a8c7ad3c045ba643f953ff1105ba75dbc`.
- All worktree changes remain uncommitted and isolated. No cloud environment, M10, Apply, commit, push, merge, or Phase 08.2 was used.
