# Legacy Import Center — integration contract

## Locked source

- Archive: `STAIGER_BG_M09_FINAL_LOCKED_20261210_064722.zip`
- Expected and verified SHA-256: `3fb1876e9b68d8c138f5febb35b3bc76a383bdd0a8a4fee137c31071792a4d0d`
- Embedded checkpoint state: `M09_FINAL_LOCKED`; project inventory: 4,345 files.
- Current source manifests report 388 machine listings, 25 legacy categories, 18 normalized categories, 3,481 media references, 2,921 source specification rows, 36 relational tables and 63,383 typed relational rows. The archive's separate general import manifest describes 28 datasets / 43,448 rows; those are not the same measure.
- Accepted source report counts: 163 rental listings and 225 sales listings, 3,274 unique original images, 7 PDFs, 3,281 media assets. All remain historical source metrics.

M09 checkpoint was opened as a read-only ZIP. Its SHA-256 was verified before reading manifest metadata. No file was extracted to the app workspace, no source rows were loaded into Supabase, no M10 operation was run, and no M09 archive was modified.

## Phase 07 interface contract

The overview shows the immutable source archive identity, digest, manifest state and historical metrics with explicit provenance. It does not claim that the application contains those listings. Every review route has an authorization gate and a visible planned/unavailable state. Import buttons, mutation forms, publication actions and media upload are intentionally absent.

## Future M10-PILOT contract

M10-PILOT is a future checkpoint after PHASE 08 and before PHASE 09. It requires separate authorization before any Supabase DEV write. The pilot sample size is determined from read-only analysis of actual M09 record distributions and must cover rental, sales, multiple categories, likely duplicate candidates, missing specifications, image assets, PDF documents, historical commercial values, repeat import, and interruption/recovery.

The eventual mapping must preserve source checkpoint identity, source table/record identity, source row hashes, original media references, normalized values and review status. Import batch identity and deterministic source-to-target mapping must support idempotent retry, conflict reporting, interruption recovery and reconciliation. Unresolved physical identity stays unresolved; no automatic machine merge. Historical price/availability remains historical. Imported records stay draft/unpublished until explicit authorized human review and publication.

Before a pilot, verify target table compatibility, RLS, referential integrity, authorization, duplicate-resolution UI, media integrity, storage budget and rollback/recovery. Record actual measured media bytes and processing estimates. Paid plan or transfer commitment needs separate approval.

## Full M10

Full integration remains PHASE 12. It must reuse the pilot's source-to-target map so pilot records are not imported twice. It must not bypass validation, idempotency, human decisions, recovery, reconciliation, audit or publication gates. PHASE 07 provides no executable integration code.
