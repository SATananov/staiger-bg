# M12.3B — Branding checkpoint (2026-12-16)

## Observed operator acceptance
- Local Studio preview and Bulgarian UX packages applied; TypeScript and 15 focused Node tests passed in Windows.
- Cloud authentication, private image loading and server-side branding preview verified. Cloud R2 reserve/complete authorization checks returned helper=true, direct roles=false, security definer=true, service execute=true, authenticated/anon execute=false for both functions.
- Operator saved a branded image as a private draft and displayed the enlarged result. This is not a full database/authorization regression suite; fresh-page reload and exact persisted record checks should be documented separately if performed.
- Studio background removal remains unavailable: runtime/model paths unset and insufficient free RAM. No Studio save or publication is implemented by this checkpoint. Client gallery selection and batch operations are pending.
- Last Storage metadata totals before the single branded test: 795,007,357 bytes against 800,000,000 operational cap; provider totals may differ. No new saves or bulk processing during this checkpoint.

## SQL source reconciliation (source only)
- `20261214000200_cloud_foundation_v1_security.sql`: exact retained Foundation source, SHA-256 `dc0f6f8bbfc09e9778ab29466193526282e1ebd6d7da421ec4baeeecfc5546a1`. Original header records the pre-apply status; this package does not execute it or assign an identity. Prior operator work reported Cloud Foundation applied.
- `20261216000100_m123b_branding_authorization.sql`: repository migration derived from the exact operator R2 APPLY file (SHA-256 `981f7671db56b1d1330ad0e1c3e1023de0d6954eee76681114c3e5f47161ac5e`). Same approved body substitutions and hashes; accepts exact post-hashes for previously patched functions and omits the operator-only singleton presence prerequisite so an unprovisioned environment can replay it. Runtime authorization still requires an active staff profile and the existing guards; no account or role grants are added. Unlike the Foundation file this migration does not insert a ledger row itself.
- Cloud R2 was applied manually, and the ledger for this new migration has not been reconciled. Do not run `supabase db push`, migration repair, or any of these SQL files as part of this source checkpoint. Review actual Cloud migration history and exact body hashes before future migration operations. Fresh database replay has not been tested for these files here.
- The original R2 DRY RUN/APPLY/ROLLBACK/VERIFY package remains external operator evidence. Local rollback removes only newly added files, not SQL changes in Cloud.

## Security
No credentials, personal account identifiers, signed URLs, or storage exports included. No Docker or environment changes. No commit/push performed by APPLY.
