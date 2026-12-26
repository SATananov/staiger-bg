BEGIN;
CREATE FUNCTION private.home_layout_valid(p jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE o jsonb; k text;
BEGIN
 IF p IS NULL OR NOT (p ? 'sectionOrder') THEN RETURN true; END IF;
 o:=p->'sectionOrder';
 IF jsonb_typeof(o) IS DISTINCT FROM 'array' THEN RETURN false; END IF;
 IF jsonb_array_length(o)<>5 THEN RETURN false; END IF;
 FOREACH k IN ARRAY ARRAY['rentals','sales','featured','services','about'] LOOP
  IF NOT (o ? k) THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION private.home_layout_valid(jsonb) FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE private.site_home_hero ADD CONSTRAINT home_layout_draft_valid CHECK(private.home_layout_valid(draft)),
 ADD CONSTRAINT home_layout_published_valid CHECK(private.home_layout_valid(published));
ALTER TABLE private.site_home_hero_history ADD CONSTRAINT home_layout_history_valid CHECK(private.home_layout_valid(content));
COMMIT;
