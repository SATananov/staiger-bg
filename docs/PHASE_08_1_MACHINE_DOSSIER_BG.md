# PHASE 08.1 — Machine Dossier Foundation

## Delivery scope

Adds an MFA-protected, database-backed administrative machine list, draft dossier creation and editing, separate rental/sales offerings, optimistic concurrency, soft archive/restore and Owner-only serial access. All changes are isolated on `codex/phase-08.1`; migrations are authored only and are not applied to Supabase.

## Architecture decisions

- `machines` remains the single physical-asset record. Rental and sales offers continue to use `listings` and `UNIQUE(machine_id,kind)`.
- Machine/listing content is saved with one transactional database RPC. A `row_version` compare prevents stale writes. The RPC explicitly checks active staff role and AAL2; editor writes stay draft/unverified, while admin/owner may set the condition field.
- Serial numbers move from the publicly selectable machine row to `private.machine_confidential_details`. Owner-only RLS and an Owner/AAL2 RPC gate access. Existing serial values are copied before the public column is dropped.
- Legacy serial text is preserved without a new length limit or whitespace normalization. Owner form saves submit the existing value unchanged unless edited.
- Published records cannot be edited by this draft workflow. Initial publication is guarded as Owner-only and requires approved review status. Revision editing is deferred to PHASE 08.7.
- Archival is soft and version-checked; only Owner can archive or restore unpublished records. Audit triggers remain enabled.
- Admin and Owner can associate existing media through the Phase 06 RPC. Editor media association is temporarily unavailable; draft media management remains a PHASE 08.3 obligation. The Phase 08.1 form does not upload, order or approve media.
- The forward-only migration adds `listing_translations.updated_at`: Phase 04 already attached the generic update trigger, but the original table definition omitted the column that trigger writes.
- Save RPC upserts use named unique constraints and qualified version columns to avoid PL/pgSQL output-variable name ambiguity.
- M09 identities remain provisional; no manufacturer/model inference, identity merge, pricing import or media ingest is included.

## Migration

`20261211000100_phase081_machine_dossier.sql` is a new forward-only migration. It protects serial data, adds a row version, provides transactional save/archive/restore/read RPCs and guards initial publication and edits to published fields. It has been executed only in an isolated disposable local acceptance database; it has not been applied to Supabase DEV or Production.

## Known limits at this checkpoint

- Forms currently maintain Bulgarian machine and offer titles. Locale expansion and dynamic specification editing belong to PHASE 08.2.
- The database stores machine specifications, but PHASE 08.1 does not provide their dynamic editor.
- Published-content revision workflow, review queue and publication UI are deferred to PHASE 08.7; the guard prevents unreviewed content mutation in the meantime.
- Upload, gallery ordering/approval, central document registry/versioning, document provenance and import review remain later Phase 08 scope. Phase 08.1 document association is limited to listing documents supported by the existing schema.
- PostgreSQL RLS and RPC tests ran with synthetic `request.jwt.claim.*` values and database roles. They do not simulate GoTrue login, authenticator MFA/AAL2 issuance, PostgREST, Storage API or browser sessions.
- The disposable test database used minimal local Auth and Storage SQL compatibility stubs. Real Supabase Auth, Storage, DEV, Production and authenticated browser acceptance remain outstanding.
- See [the database acceptance report](./PHASE_08_1_DB_ACCEPTANCE.md) and the reproducible SQL/PowerShell harnesses in `tests/phase08/`.
