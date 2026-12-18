BEGIN;
CREATE OR REPLACE FUNCTION private.adm_site_content_valid(p jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE loc text; page jsonb; section jsonb;
BEGIN
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 FOREACH loc IN ARRAY ARRAY['bg','en','el','sr'] LOOP
  page:=p->loc;
  IF jsonb_typeof(page) IS DISTINCT FROM 'object' OR
     jsonb_typeof(page->'title') IS DISTINCT FROM 'string' OR
     jsonb_typeof(page->'lead') IS DISTINCT FROM 'string' OR
     length(btrim(coalesce(page->>'title',''))) NOT BETWEEN 1 AND 160 OR
     length(btrim(coalesce(page->>'lead',''))) NOT BETWEEN 1 AND 1200 OR
     jsonb_typeof(page->'sections') IS DISTINCT FROM 'array' THEN RETURN false; END IF;
  IF jsonb_array_length(page->'sections') NOT IN (3,7) THEN RETURN false; END IF;
  FOR section IN SELECT value FROM jsonb_array_elements(page->'sections') LOOP
   IF jsonb_typeof(section) IS DISTINCT FROM 'object' OR
      jsonb_typeof(section->'heading') IS DISTINCT FROM 'string' OR
      jsonb_typeof(section->'body') IS DISTINCT FROM 'string' OR
      length(btrim(coalesce(section->>'heading',''))) NOT BETWEEN 1 AND 160 OR
      length(btrim(coalesce(section->>'body',''))) NOT BETWEEN 1 AND 3000 THEN RETURN false; END IF;
  END LOOP;
 END LOOP;
 RETURN true;
END $$;
COMMIT;
