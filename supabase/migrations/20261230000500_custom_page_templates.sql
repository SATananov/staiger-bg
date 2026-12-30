BEGIN;
DO $$
BEGIN
 IF to_regprocedure('private.custom_page_content_ok(jsonb,boolean)') IS NULL OR
 to_regprocedure('private.custom_page_base_content_ok(jsonb,boolean)') IS NOT NULL THEN
  RAISE EXCEPTION 'Custom pages V2 is required, or templates already installed';
 END IF;
END $$;
ALTER FUNCTION private.custom_page_content_ok(jsonb,boolean) RENAME TO custom_page_base_content_ok;
CREATE FUNCTION private.custom_page_content_ok(c jsonb,publishing boolean) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog,private AS $$
DECLARE b jsonb; t jsonb; img jsonb; l text; s text; ids text[]:='{}';
BEGIN
 IF private.custom_page_base_content_ok(c,publishing) IS NOT TRUE THEN RETURN false; END IF;
 IF c ? 'template' AND (jsonb_typeof(c->'template') IS DISTINCT FROM 'string' OR
  coalesce(c->>'template','') NOT IN ('standard','service','gallery')) THEN RETURN false; END IF;
 IF NOT (c ? 'blocks') THEN RETURN true; END IF;
 IF jsonb_typeof(c->'blocks') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF jsonb_array_length(c->'blocks')>20 THEN RETURN false; END IF;
 FOR b IN SELECT value FROM jsonb_array_elements(c->'blocks') LOOP
  IF jsonb_typeof(b) IS DISTINCT FROM 'object' OR
   jsonb_typeof(b->'id') IS DISTINCT FROM 'string' OR
   coalesce(b->>'id','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR
   (b->>'id')=ANY(ids) OR jsonb_typeof(b->'visible') IS DISTINCT FROM 'boolean' OR
   coalesce(b->>'kind','') NOT IN ('text','image-left','image-right','gallery','contact') OR
   jsonb_typeof(b->'images') IS DISTINCT FROM 'array' OR jsonb_typeof(b->'url') IS DISTINCT FROM 'string'
  THEN RETURN false; END IF;
  ids:=array_append(ids,b->>'id');
  IF jsonb_array_length(b->'images')>6 THEN RETURN false; END IF;
  FOR img IN SELECT value FROM jsonb_array_elements(b->'images') LOOP
   s:=img#>>'{}';
   IF jsonb_typeof(img) IS DISTINCT FROM 'string' OR length(s)>300 OR NOT (
    (s ~ '^/images/[a-zA-Z0-9/_.,-]+[.](webp|png|jpg|jpeg)$' AND position('..' in s)=0)
    OR s ~ '^upload:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   ) THEN RETURN false; END IF;
  END LOOP;
  s:=b->>'url';
  IF length(s)>500 OR (s<>'' AND (position('..' in s)>0 OR NOT (
   s ~ '^/[^/][a-zA-Z0-9/_?=&%#.-]*$' OR
   s ~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?(/[a-zA-Z0-9/_?=&%#.-]*)?$'
  ))) THEN RETURN false; END IF;
  FOREACH l IN ARRAY ARRAY['bg','en','el','sr'] LOOP
   t:=b->'texts'->l;
   IF jsonb_typeof(t->'title') IS DISTINCT FROM 'string' OR jsonb_typeof(t->'lead') IS DISTINCT FROM 'string'
    OR jsonb_typeof(t->'body') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
   IF length(t->>'title')>100 OR length(t->>'lead')>500 OR length(t->>'body')>30000 THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.custom_page_content_ok(jsonb,boolean) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
