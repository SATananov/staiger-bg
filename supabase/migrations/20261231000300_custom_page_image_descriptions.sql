BEGIN;
DO $$
BEGIN
 IF to_regprocedure('private.custom_page_content_ok(jsonb,boolean)') IS NULL
 OR to_regprocedure('private.custom_page_content_with_blocks_ok(jsonb,boolean)') IS NOT NULL THEN
  RAISE EXCEPTION 'Expected custom page templates migration';
 END IF;
END $$;
ALTER FUNCTION private.custom_page_content_ok(jsonb,boolean) RENAME TO custom_page_content_with_blocks_ok;
CREATE FUNCTION private.custom_page_content_ok(c jsonb,publishing boolean) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,private AS $$
DECLARE entry record; d jsonb; l text; b jsonb; src text; refs text[]:='{}';
BEGIN
 IF private.custom_page_content_with_blocks_ok(c,publishing) IS NOT TRUE THEN RETURN false; END IF;
 IF c ? 'imageDescriptions' THEN
  IF jsonb_typeof(c->'imageDescriptions') IS DISTINCT FROM 'object' THEN RETURN false; END IF;
  IF (SELECT count(*) FROM jsonb_object_keys(c->'imageDescriptions'))>121 THEN RETURN false; END IF;
  FOR entry IN SELECT * FROM jsonb_each(c->'imageDescriptions') LOOP
   src:=entry.key; d:=entry.value;
   IF length(src)>300 OR NOT (
    (src ~ '^/images/[a-zA-Z0-9/_.,-]+[.](webp|png|jpg|jpeg)$' AND position('..' in src)=0)
    OR src ~ '^upload:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   ) OR jsonb_typeof(d->'decorative') IS DISTINCT FROM 'boolean'
   OR jsonb_typeof(d->'alt') IS DISTINCT FROM 'object' THEN RETURN false; END IF;
   FOREACH l IN ARRAY ARRAY['bg','en','el','sr'] LOOP
    IF jsonb_typeof(d->'alt'->l) IS DISTINCT FROM 'string' OR length(d->'alt'->>l)>300 THEN RETURN false; END IF;
   END LOOP;
  END LOOP;
 END IF;
 IF NOT publishing THEN RETURN true; END IF;
 IF coalesce(c->>'cover','')<>'' THEN refs:=array_append(refs,c->>'cover'); END IF;
 IF c ? 'blocks' THEN
  FOR b IN SELECT value FROM jsonb_array_elements(c->'blocks') LOOP
   IF b->>'visible'='true' AND b->>'kind'<>'contact' THEN
    IF b->>'kind'='gallery' THEN
     FOR src IN SELECT jsonb_array_elements_text(b->'images') LOOP refs:=array_append(refs,src); END LOOP;
    ELSIF jsonb_array_length(b->'images')>0 THEN refs:=array_append(refs,b->'images'->>0);
    END IF;
   END IF;
  END LOOP;
 END IF;
 FOREACH src IN ARRAY refs LOOP
  d:=c->'imageDescriptions'->src;
  IF d IS NULL THEN RETURN false; END IF;
  IF d->>'decorative'<>'true' THEN
   FOREACH l IN ARRAY ARRAY['bg','en','el','sr'] LOOP
    IF coalesce(length(btrim(d->'alt'->>l)),0)=0 THEN RETURN false; END IF;
   END LOOP;
  END IF;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.custom_page_content_ok(jsonb,boolean) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
