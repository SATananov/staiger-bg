# ADM-V4.0-HF01 — Международна клиентска база

Baseline: ADM-V4.0 installed and locally accepted, original SQL migration applied.
This is an additive upgrade; no existing customer values, roles, IDs, contacts,
history, public catalogue or user account configuration are changed by the migration.

## Design boundaries
- Countries: priority markets Bulgaria, Greece, Serbia plus manual other country. Major-city
  suggestions are intentionally not an exhaustive settlement registry; type/search or enter any
  valid place, including local scripts. Switching country clears the city and postal code
  in the unsaved form, but not saved data or the phone/address.
- Postal code is stored as text. Phone prefix is a country-specific hint only; never silently
  alter phone numbers. Preferred language is independently editable, and proposed on new records.
  Existing records retain empty preference defaults until a staff member chooses values.
- Currency is a preference only, never a quote price, exchange rate, invoice or tax assumption.
  Relationship and contact channel are optional; interests support multiple controlled choices.
- Bulgaria retains the previous identifier checks. Greek and Serbian company tax fields accept
  the local numeric formats; Greek digits are saved with EL prefix and Serbian digits without
  RS prefix. This is format normalization only, not VAT registration or tax-status verification.
  Existing nonstandard Greek/Serbian tax strings are permitted unchanged in the same country.
  Foreign registration numbers otherwise retain the general input checks. Other countries
  can be entered manually. No personal national identity number is collected.
- Reference for Greek EL prefix: European Commission, TAXUD EORI guidance (VAT identifier field):
  https://taxation-customs.ec.europa.eu/document/download/bbe4c653-3b6d-4bed-932c-61bb77711384_en
  Serbian PIB format: Tax Administration rulebook, article 2:
  https://purs.gov.rs/upload/media/2025/2/4/368701/Pravilnikoporeskomidentifikacionombroju-1.pdf
- Normalized registration uniqueness recognizes the three country aliases; an existing alias
  collision stops the entire migration. Do not remove the guard or automatically merge rows.
  Exact-match warnings use customer name / primary email / primary phone digits only, including
  archived records, bounded to five matches; they are advisory, not a fuzzy matching engine.
  No repeated warning for unchanged identity fields. If a candidate exists, staff confirms
  the same submitted values or reviews the linked existing dossier first.
- Original owner/admin AAL2 checks are reused. No role grants, new public data access, network
  call or dependency. Existing write RPC performs the versioned atomic write and audit; the
  additional preference update is part of the same transaction. The old RPC remains unchanged.

## Acceptance steps
1. Apply the patch only after CheckOnly passes; run CHECK_LOCAL_ADMV40_HF01.ps1. Stop on failure.
2. Review and apply 20261217001200_adm_v40_hf01_international.sql once, then run ADM_V40_HF01_VERIFY.sql
   in Supabase SQL Editor. Expect table RLS true and direct access false; three RPCs with
   security_definer/authenticated true, anon/service false; all five final checks true.
   If a uniqueness collision stops migration, investigate existing entries with authorized
   staff; never disable uniqueness or auto-merge.
3. Restart local application if needed. Open the already created customer; verify old values,
   stable number and history, and blank optional preferences. Save edited preferences, reopen.
4. Create clearly synthetic companies for BG, GR, RS and an additional country. Verify country
   chooser, suggestions, manual city text, postal code, relevant company labels and language
   suggestion. Verify changing language does not change country. Select two interests and
   manually select currency. For tests use fictional format examples only; do not imply that
   a value accepted by syntax checks is an actual valid identifier. Test wrong Greek/Serbian
   tax format on a new company.
5. Verify multiple optional contacts stay collapsed; primary client contacts and responsible
   STAIGER employee have distinct labels. Check customer and company forms on mobile.
6. Verify potential duplicate on matching synthetic primary email/name/phone. Review link
   opens existing dossier in new tab; cancel by leaving the form or confirm explicitly.
   Change a form field after confirmation and save again; confirmation must be renewed if
   the same matches still apply. Hard duplicate registration, including archived record
   or country alias, must still be rejected. Edit only preferences on a previously confirmed
   duplicate; warning should not repeat. Archive/restore and stale version checks still work.
7. Test country, status, type, relationship and assignee filters together across pagination.
   Verify owner and admin allowed, other roles denied. Confirm existing admin and public
   catalogue unchanged. No real customer information needed for acceptance.
8. Commit ADM-V4.0 and HF01 together only after browser/database acceptance, then push and
   check published commit on Netlify. No automatic apply, commit, push or database execution.
