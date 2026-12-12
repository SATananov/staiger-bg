# Phase 08.1 — Independent review correction checkpoint

## Scope and disposition

This correction round addresses F081-01 through F081-04 and the four P2 UI corrections using the existing isolated worktree and a new forward-only migration. No M09 source data, DEV/Production database, or Phase 04–06 migration was changed. No import, Apply, commit, push, merge, or Phase 08.2 work was performed.

| Finding | Disposition | Evidence |
| --- | --- | --- |
| F081-01 — mutation authorization | Database boundaries now retain existing Owner/Administrator/Editor RLS-scoped insert/update rights, deny direct hard deletes, make machine archive/restore Owner+AAL2 only even through direct DML, and reject offering soft deletion. Media association writes use role-checked Phase 08.1 wrappers. | `20261211000200_phase081_review_corrections.sql`, `20261211000300_phase081_authorized_dml_versions.sql`, `database-correction-acceptance-final6.log` |
| F081-02 — versions and lost updates | Machine, translation, listing, listing translation and specification rows have positive versions; updates must advance exactly once. Related rows bump the parent dossier version, while dossier, media attachment and main-image operations compare expected versions. Two concurrent races each allowed one commit and rejected the stale writer. | `20261211000300_phase081_authorized_dml_versions.sql`, `database-concurrency-race-final6-session.log`, `database-correction-media-race-final6-session.log` |
| F081-03 — offerings on existing drafts | The form can add either missing offering later, keep both on one machine, edit an existing draft offer, preserve unchecked offers, and keep price/status intact on unrelated edits. Commercial update is explicit and restricted to Owner/Administrator. Deletion remains unavailable. | `src/app/admin/workspace/machines/[machineId]/page.tsx`, `src/app/admin/workspace/machines/actions.ts`, SQL cases CORR-DB-02/03/07/08 |
| F081-04 — confidential serial | Read failure, no row (`NULL`) and stored empty string are distinct. Unrelated save sends `unchanged`; Owner must choose replace or clear. Replacement is stored exactly, including surrounding whitespace and empty text; clear stores `NULL`. | Same machine form/actions, SQL case CORR-DB-04, Phase 08 source assertions |
| P2 — controls and states | Condition edits appear only to Owner/Admin; unavailable dossier reads differ from empty states; serial read errors cannot erase data; publication archive has a Bulgarian label distinct from soft-deleted machine archive; successful media association is shown. | Machine list/detail pages, `labels.ts`, source assertions |

### Authorization matrix exercised

| Operation | Owner | Administrator | Editor |
| --- | --- | --- | --- |
| Create/edit a draft dossier and offers | Yes, AAL2 | Yes, AAL2 | Draft/unverified only, AAL2 |
| Set verified machine condition | Yes | Yes | No |
| Price and availability | Yes | Yes | No |
| Set/clear confidential serial | Yes, AAL2 | No | No |
| Attach catalog media | Yes, AAL2 | Yes, AAL2 | No |
| Approve content | Yes, including own, AAL2 | Yes, AAL2 | No |
| Initial publication | Yes, including own approved content, AAL2 | No | No |
| Withdraw published content | Yes | Yes | No |
| Soft archive/restore machine | Yes, AAL2 | No | No |
| Delete machine/offer/media/document rows | No authorized hard-delete path | No | No |

The current schema uses `publication_status='archived'` for withdrawn content. `withdrawn` is a sale availability value and is not in the Phase 04 `publication_state` enum. Soft archival of the machine record is separately represented by `machines.deleted_at`.

## Forward-only migrations

- `20261211000200_phase081_review_corrections.sql` restricts direct private serial and media relation writes, applies exact serial tri-state behavior, and provides expected-version media wrappers and controlled commercial updates.
- `20261211000300_phase081_authorized_dml_versions.sql` restores the Phase 04 role-scoped direct insert/update surfaces without restoring delete; adds child row versions, exact-increment guards, aggregate version bumps, Owner+AAL2 archive/restore protection on every machine update interface, and blocks offering deletion.
- Previously applied Phase 04–06 SQL remains unchanged. All migrations were executed only in the disposable local PostgreSQL test environment; none were applied to Supabase.

## Execution evidence

The correction matrix used a fresh synthetic database named `phase081_correction_final6` inside the retained Docker container `staiger-bg-phase081-correction-db-20261211`, with no network or port bindings. The Auth/Storage bootstrap consists only of minimal compatibility stubs. Database roles and JWT/AAL claims were synthetic; this is actual PostgreSQL execution but not GoTrue authentication or MFA acceptance.

- SQL authorization/mutation matrix: CORR-DB-01 through CORR-DB-08 passed (eight groups). `database-correction-acceptance-final6.log`.
- Machine compare-and-swap race: one commit, one stale conflict, aggregate version 2→4. `database-correction-concurrency-race-final6-session.log`.
- Media main-image race: one commit, one stale conflict, exactly one main image, aggregate version 36→39. `database-correction-media-race-final6-session.log`.
- Full local schema/fixture migration sequence: passed. `database-migration-final6-session.log`.
- Source/unit/regression tests rerun: Phase 05 10/10, Phase 06 13/13, Phase 08 6/6. Logs: `test-phase05-final.log`, `test-phase06-final.log`, `test-phase08-final.log`.
- TypeScript check and ESLint passed: `typecheck-final.log`, `lint-final.log`.
- Webpack production build passed: `production-build-webpack-final.log`. Default Turbopack build acceptance remains outstanding; the prior attempt could not compile through the isolated worktree's external dependency resolution.

No authenticated browser session or UI interaction test was performed. GoTrue/MFA/AAL2 issuance, PostgREST authorization, Supabase Storage API behavior and actual document/image upload were not tested. No real files were uploaded.

## Remaining blocker

The application does not yet expose the submit/review/approve/publish/withdraw workflow controls. During this correction round, adding a new `phase081_review_machine_dossier` database workflow RPC was rejected by the automatic approval reviewer as security-sensitive review/publication workflow outside the authorized correction scope (deferred Phase 08.7). The attempted patch was not applied, and no equivalent workflow was added. Existing database permissions/guards were tested directly, but application-level review and publication UX remains a separate authorization requirement before those lifecycle transitions can be accepted end to end.

## Environment and protection checks

- Isolated worktree: `C:\Users\stana\.codex\worktrees\codex\phase-08.1\staiger-bg`
- Branch: `codex/phase-08.1`
- HEAD remains `d23d0b0a8c7ad3c045ba643f953ff1105ba75dbc`; changes are uncommitted and isolated.
- The 77-path changed-file/evidence inventory is in `evidence/phase081-correction-round/changed-file-inventory.txt`.
- Original checkout and protected refs were checked after this round; see checkpoint response for current status and exact refs.
