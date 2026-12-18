# Commercial offer revisions
1. Apply the patch locally after preflight. Run npm.cmd run typecheck and npm.cmd run build.
2. Review and apply 20261218000500_adm_offer_commercial_revisions.sql once in Supabase SQL Editor. Run ADM_OFFER_COMMERCIAL_VERIFY.sql separately. Expect true, false, false, true, true.
3. Open Machines → Rentals, select a published offer and Edit offer. Change price, currency, unit, VAT inclusion and availability as appropriate. Save draft. Confirm the public offer remains unchanged.
4. Sign in as owner with MFA and publish the saved draft. Check the rental listing and detail in the public site, including the relevant language. Repeat for sales. Check the internal dossier remains intact. Public caches or external hosting may delay visibility.
5. Check discard and stale-version handling using two tabs. Admin may save and discard drafts, only owner may publish. Existing draft/unpublished offers are outside this editor.
6. No payment integration, tax calculation, reservation calendar, deployment or automatic database execution is included.
