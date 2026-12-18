# ADM-V4.0 — Клиентска база

Baseline: ADM-V3 commit 06c7852. No replacement of existing roles, authentication,
catalogue, published pages, company record, or invitation workflow.

## Scope and decisions
- Private customer registry: companies or individuals, automatic stable customer number, legal identifiers where appropriate, address, email, phone, responsible eligible owner/administrator, up to five contact persons, notes.
- Owner and administrator (including verified protected system administrator through existing authority) only; no automatic grant to clerk, editor, employee. AAL2 is mandatory at page, action and database boundaries.
- Registration duplicate prevention uses country + nonempty registration number for companies, including archived records. Bulgarian registration/VAT syntax only, not registry validation. Country is editable text; spelling/country variants and records without registration numbers need human review.
- No personal national identification numbers, no automatic imports or merging, no hard delete in the interface. Archive is a business status, not a privacy erasure mechanism.
- History records who/when/what operation for this dossier, not full old/new PII. Existing global audit UI is unchanged. No offer or contract fields, attachments, sending or PDF generation in this release; dedicated modules follow separately.
- No new dependency or environment variable. No public page changes.

## Local acceptance
1. Run CHECK_LOCAL_ADMV40.ps1 from the verified patch folder; stop on any failure.
2. Review migration docs/database-review/20261217001100_adm_v40_customers.sql before running it once in the intended Supabase SQL Editor. Do not copy bare SQL into PowerShell.
3. Execute ADM_V40_VERIFY.sql in SQL Editor. Expected: one private table RLS true, all direct access false; six RPC rows, security_definer/authenticated true, anon/service false; all four final checks true.
4. Use the existing authorized verified sign-in in local development. Do not insert real customer data until acceptance is complete.

## Browser and permissions acceptance
- Business activities → Clients; verify initially empty list or existing data, create a synthetic company and a synthetic individual. Verify numbers differ; save/reopen, edit two contacts and notes; search name, number, registration, and contact email. Verify both filters and paging.
- For a synthetic company use a clearly fictional registration number in the correct format, then attempt a duplicate including after archive. It must not be added; entered form values remain visible. Try an invalid EIK and email. No personal data in test records.
- Two tabs editing the same synthetic customer: after one save, the older tab must get the conflict message, without overwriting the first change. Reload before resaving.
- Archive and restore a synthetic record, confirm history (created, updated, archived, restored). No permanent deletion. Archived customer is read-only until restored.
- Confirm owner and ordinary administrator can use the module. Editor, clerk, employee and logged-out users must have no access via menu or direct route. Confirm verified two-step protection remains mandatory.
- Check responsive desktop/mobile, Bulgarian messages, staff dossiers, catalogue navigation and public sales/rentals.
- After browser acceptance only: review git diff, commit exact patch files, push feature/catalog-integration, verify Netlify publish corresponds to the commit. No automatic deployment from this package.
- Keep the synthetic test records archived, clearly identified as test data; never enter actual third-party details for verification.
