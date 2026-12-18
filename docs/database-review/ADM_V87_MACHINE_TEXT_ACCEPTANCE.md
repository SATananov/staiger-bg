# ADM V8.7 — machine text revisions, first increment

Scope: existing approved and published machine and offering translations.
Owner and administrator can save/discard a private draft. Only an owner with
AAL2 can publish. This increment does not edit images, specifications, prices,
customers, staff or other website sections. Existing publication safeguards
remain enabled. No public records change when saving a draft.

## Acceptance
1. Apply the SQL once in a test Supabase project after reviewing it. Run the
   verification SQL. Expect true, true, false, true, false, false.
2. Run npm.cmd run typecheck and npm.cmd run build locally.
3. On a synthetic published machine, open Edit published text. Change an
   existing translation, save, reopen and verify the public listing is unchanged.
4. Discard a draft and verify the public listing remains unchanged. Save another
   draft and publish as owner with MFA. Check the listing in that language and
   the revision history. Publishing uses the saved draft, so save changes first.
5. Verify an administrator cannot publish and other staff cannot open the
   revision page. Check concurrent changes reject stale drafts.
6. Verify existing draft editing and unrelated internal customer/staff records
   are unchanged. Only deploy after database and browser acceptance.

The SQL uses a single transaction for publication. Test the migration and
runtime behavior in a disposable database before production use.
