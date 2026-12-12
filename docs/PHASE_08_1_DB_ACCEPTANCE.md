# PHASE 08.1 — Local Database Acceptance

## Environment

- Container: `staiger-bg-phase081-db-final-20261211`
- Container ID: `0c2de5fc101bbb4af2eaab0a43b9f252dae91cbf23da58b06ae6e4a98dc810ca`
- Image: `public.ecr.aws/supabase/postgres:17.12.0.006` (cached)
- Database: `phase081_acceptance_postgres`
- Migration role: `postgres` (non-superuser, `BYPASSRLS`)
- Network: `staiger-bg-phase081-local-net-20261211` (`internal=true`)
- Volume: `staiger-bg-phase081-data-final-20261211`
- Host port bindings: none

The Auth and Storage interfaces needed by migrations were supplied by [db-compat-bootstrap.sql](../tests/phase08/db-compat-bootstrap.sql). Synthetic rows were loaded from [db-pre-migration-fixtures.sql](../tests/phase08/db-pre-migration-fixtures.sql) before Phase 08.1 ran. The compatibility bootstrap is not a GoTrue or Storage API implementation.

## Applied SQL, in order

1. `tests/phase08/db-compat-bootstrap.sql`
2. `supabase/migrations/20261210000100_phase04_core.sql` — unchanged
3. `supabase/migrations/20261210000200_phase05_storage_media.sql` — unchanged
4. `supabase/migrations/20261210000300_phase06_auth_authorization.sql` — unchanged
5. `tests/phase08/db-pre-migration-fixtures.sql` — synthetic users, roles, machines, listings, translations and historical price
6. `supabase/migrations/20261211000100_phase081_machine_dossier.sql`

Every SQL file completed successfully in the final database. Phase 08.1 copied both synthetic legacy serial values, including an 184-character value with surrounding whitespace, before dropping the old column. The legacy machine/listing links and EUR 875.20 historical price remained intact.

## Test results

[database-acceptance.sql](../tests/phase08/database-acceptance.sql) passed all 14 numbered SQL test groups. It exercised:

- Owner create/edit, rental and sale offerings on one machine, serial read/write, media and private-document authorization.
- Admin draft approval/pricing/withdrawal permissions, with initial publication, republication, archive, private serial and Owner-only document restrictions.
- Editor draft create/edit permissions and denials for verified conditions, commercial price/status changes, serial operations and media association.
- Anonymous published-data boundary; AAL1 rejection; optimistic stale-version rejection; Owner-only archive/restore; last active Owner safeguard.
- Published-field and identity protection, audit/revision consistency, serial confidentiality, historical data preservation and transactional rollback after a later offering fails.

[database-concurrency-setup.sql](../tests/phase08/database-concurrency-setup.sql) and [database-concurrency-race.ps1](../tests/phase08/database-concurrency-race.ps1) ran two independent sessions against the same expected version. One committed, one returned the stale-version error, and `row_version` ended at 2. This is DB test group 15.

### Test classification

- Database execution: **15 groups passed** on the final database. The RPC and RLS paths ran as `authenticated` or `anon` database roles.
- Identity/MFA: test JWT claim settings (`request.jwt.claim.sub`, `request.jwt.claims`) were synthetic. No GoTrue authentication or actual MFA/AAL2 challenge was exercised.
- Storage: Phase 06 SQL authorization and association functions were exercised with synthetic media metadata. No Storage API, object upload/download, signed URL or malware/document scanning service was run.
- Application tests: source/unit tests are separate from the SQL results and are reported in the Phase 08.1 checkpoint.

## Corrections from live execution

The first database runs exposed and led to fixes in the Phase 08.1 migration:

1. `RETURNS TABLE(machine_id, row_version)` made unqualified `ON CONFLICT` and update references ambiguous in PL/pgSQL. The migration now names the existing unique constraints and qualifies the row-version update.
2. Phase 04 attaches an `updated_at` trigger to `listing_translations`, but the original table lacks that column. The Phase 08.1 forward migration adds it so listing translation upserts work. Phase 04–06 files were not changed.

The final migration and test matrix were rerun in a fresh database after these corrections. Earlier failed databases and the initial failed container startup were left in place as execution evidence; no Docker cleanup was run.

## Remaining acceptance

Actual GoTrue-issued claims, authenticator MFA/AAL2, PostgREST behavior, Supabase Storage API/object policy behavior, file scanning, authenticated browser flows, and approved DEV/Production deployment checks remain untested. No DEV or Production endpoint was contacted. This database result is local SQL/RLS/RPC acceptance only.
