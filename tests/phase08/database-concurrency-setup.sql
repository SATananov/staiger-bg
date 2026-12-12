-- Run after database-acceptance.sql in the disposable acceptance database.
-- Creates the synthetic row used by database-concurrency-race.ps1.
\set ON_ERROR_STOP on
SELECT set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',false);
SELECT set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000101","role":"authenticated","aal":"aal2"}',false);
SET ROLE authenticated;
SELECT * FROM public.phase081_save_machine_dossier(
  NULL,NULL,jsonb_build_object(
    'catalog_number','P081-CONCURRENT-001','category_id','00000000-0000-4000-8000-000000000201',
    'condition','unknown','title','Concurrent synthetic draft','offerings','[]'::jsonb));
RESET ROLE;
