# ADM-V4.0-HF02

Country-first customer form. ISO country selection, editable international telephone
prefix, regional and postcode suggestions, manual fallback, and owner-only deletion
of archived records. Existing records are preserved by the migration.

## Reference data

- Countries and dialing hints derived from https://github.com/mledoze/countries
  (ODbL, see countries-license.txt). Localized country labels use ICU/Intl.
  Vatican and Saint Helena hints were corrected; disputed Western Sahara is blank.
  Shared calling codes are possible. Prefixes are suggestions only.
- BG and RS postal rows derived from GeoNames via
  https://github.com/symerio/postal-codes-data . Credit: https://www.geonames.org/
  and https://www.geonames.org/export/zip/ . GeoNames publishes postal data under
  CC BY 3.0; the mirror describes CC BY 4.0. Rows were reduced and deduplicated.
- GR place/postcode pairs from https://github.com/leonidasmich/greek-postal-codes
  (MIT, see greek-postal-license.txt). The source describes major urban areas.
- These datasets are suggestions, not authoritative or exhaustive national registers.
  Region data is available for some BG records; RS/GR region coverage is absent.
  Names and postal codes may differ from official postal delivery requirements.
  Bulgaria's official settlement register is https://nrnm.nsi.bg/ekatte/index .
  Verify data provenance and license conditions before redistributing further.
- Reference snapshot prepared 2026-12-18. Refresh by reviewing sources, regenerating
  the two JSON files and running reference tests. No external API calls are made by
  the form. Display attribution in the admin before public redistribution.

## Acceptance

1. Run CHECK_LOCAL_ADMV40_HF02.ps1 after applying the patch. It runs customer tests,
   typecheck and production build. Resolve failures before migration.
2. Review and run 20261218000100_adm_v40_hf02_reference.sql once in Supabase.
   Run ADM_V40_HF02_VERIFY.sql separately. Expect RLS and region true, all direct
   access false. Both functions security_definer and authenticated_execute true,
   anon_execute and service_execute false.
3. Create fictional BG/GR/RS customers. Verify country first, postal suggestions,
   manual entry, editable phone and distinct staff/client contacts. Test a fourth
   country and existing records. Check save/reopen, archive/restore and duplicates.
4. Only an owner with AAL2 can permanently delete an archived record after entering
   its number and confirming. The database refuses deletion whenever any foreign
   key references the customer table. Review retention obligations before deletion.
   Test only with a disposable fictional record. Deletion leaves an audit event.
5. Check browser layout and permissions. No commit, push or deployment is automatic.
