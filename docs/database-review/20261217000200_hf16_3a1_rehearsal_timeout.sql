-- HF16.3A.1: record the already-applied function-local timeout change for review/replay.
-- No data changes; do not re-run on the live database (already installed).
BEGIN;
ALTER FUNCTION public.hf16_rehearse_legacy(text,text,boolean) SET statement_timeout TO '60s';
NOTIFY pgrst,'reload schema';
COMMIT;
