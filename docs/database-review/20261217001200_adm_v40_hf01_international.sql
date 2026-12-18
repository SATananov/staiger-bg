-- ADM-V4.0-HF01 — additive international preferences. Review and apply once.
BEGIN;
DO $$ BEGIN
 IF to_regclass('private.adm_v40_customers') IS NULL OR
    to_regprocedure('public.admin_v40_customer_save(uuid,integer,jsonb,uuid)') IS NULL OR
    to_regprocedure('private.adm_v40_customer_allowed()') IS NULL THEN RAISE EXCEPTION 'ADM-V4.0 required'; END IF;
END $$;

ALTER TABLE private.adm_v40_customers
 ADD COLUMN postal_code text NOT NULL DEFAULT '' CHECK(length(postal_code)<=20 AND postal_code !~ '[[:cntrl:]]'),
 ADD COLUMN preferred_language text NOT NULL DEFAULT '' CHECK(preferred_language IN ('','bg','el','sr','en')),
 ADD COLUMN preferred_currency text NOT NULL DEFAULT '' CHECK(preferred_currency IN ('','EUR','RSD','USD','GBP','CHF','BGN')),
 ADD COLUMN relationship text NOT NULL DEFAULT '' CHECK(relationship IN ('','prospect','customer','partner')),
 ADD COLUMN contact_channel text NOT NULL DEFAULT '' CHECK(contact_channel IN ('','phone','email')),
 ADD COLUMN interests text[] NOT NULL DEFAULT ARRAY[]::text[] CHECK(cardinality(interests)<=4 AND interests <@ ARRAY['sales','rentals','transport','service']::text[]);

-- Recognize the three core markets under common native/Latin aliases.
-- Existing customer values are not rewritten; the normalized key strengthens the unique guard.
CREATE FUNCTION private.adm_v40_hf01_country_key(p_country text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
 SELECT CASE
 WHEN lower(btrim(p_country)) IN ('българия','bulgaria','bg') THEN 'BG'
 WHEN lower(btrim(p_country)) IN ('гърция','greece','gr','el','ελλάδα','ελλάς','hellas') THEN 'GR'
 WHEN lower(btrim(p_country)) IN ('сърбия','serbia','rs','србија','srbija') THEN 'RS'
 ELSE 'other:'||lower(btrim(p_country)) END
$$;
-- Fail the entire migration if historical aliases already collide. Never merge clients automatically.
CREATE UNIQUE INDEX adm_v40_hf01_country_registration_unique ON private.adm_v40_customers
 (private.adm_v40_hf01_country_key(country),upper(btrim(registration))) WHERE kind='company' AND registration<>'';
CREATE INDEX adm_v40_hf01_assignee_idx ON private.adm_v40_customers(assignee,archived,name,id);
REVOKE ALL ON TABLE private.adm_v40_customers FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_v40_customer_save_international(p_id uuid,p_version integer,p_data jsonb,p_assignee uuid,p_preferences jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_id uuid; v_key text; v_country text; v_tax text; v_interests text[]; v_field text; v_old_tax text; v_old_key text;
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM private.adm_v40_check_customer(p_data);
 IF jsonb_typeof(p_preferences) IS DISTINCT FROM 'object' OR pg_column_size(p_preferences)>4096 THEN RAISE EXCEPTION 'Invalid preferences' USING ERRCODE='22023'; END IF;
 FOREACH v_field IN ARRAY ARRAY['postal_code','preferred_language','preferred_currency','relationship','contact_channel'] LOOP
   IF jsonb_typeof(p_preferences->v_field) IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid preference' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF length(p_preferences->>'postal_code')>20 OR p_preferences->>'postal_code' ~ '[[:cntrl:]]'
 OR p_preferences->>'preferred_language' NOT IN ('','bg','el','sr','en')
 OR p_preferences->>'preferred_currency' NOT IN ('','EUR','RSD','USD','GBP','CHF','BGN')
 OR p_preferences->>'relationship' NOT IN ('','prospect','customer','partner')
 OR p_preferences->>'contact_channel' NOT IN ('','phone','email') THEN RAISE EXCEPTION 'Invalid preference' USING ERRCODE='22023'; END IF;
 IF jsonb_typeof(p_preferences->'interests') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid interests' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_preferences->'interests')>4 THEN RAISE EXCEPTION 'Invalid interests' USING ERRCODE='22023'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_preferences->'interests') AS e(value) WHERE jsonb_typeof(e.value)<>'string' OR e.value#>>'{}' NOT IN ('sales','rentals','transport','service')) THEN
   RAISE EXCEPTION 'Invalid interests' USING ERRCODE='22023';
 END IF;
 SELECT coalesce(array_agg(value),ARRAY[]::text[]) INTO v_interests FROM jsonb_array_elements_text(p_preferences->'interests') AS e(value);
 IF cardinality(v_interests)<>(SELECT count(DISTINCT value) FROM unnest(v_interests) AS e(value)) THEN RAISE EXCEPTION 'Duplicate interests' USING ERRCODE='22023'; END IF;

 v_key:=private.adm_v40_hf01_country_key(p_data->>'country');
 v_country:=CASE v_key WHEN 'BG' THEN 'България' WHEN 'GR' THEN 'Гърция' WHEN 'RS' THEN 'Сърбия' ELSE btrim(p_data->>'country') END;
 v_tax:=p_data->>'vat';
 -- Only format checks for local company identifiers, not official registry status.
 -- Preserve nonstandard historical identifiers if unchanged and the same country.
 IF p_id IS NOT NULL THEN
   SELECT c.vat,private.adm_v40_hf01_country_key(c.country) INTO v_old_tax,v_old_key FROM private.adm_v40_customers c WHERE c.id=p_id AND c.version=p_version;
   IF NOT FOUND THEN RAISE EXCEPTION 'Customer changed' USING ERRCODE='40001'; END IF;
 END IF;
 IF v_tax<>'' AND v_key IN ('GR','RS') THEN
   IF v_key='GR' AND v_tax ~ '^(EL)?[0-9]{9}$' THEN v_tax:='EL'||regexp_replace(v_tax,'^EL','');
   ELSIF v_key='RS' AND v_tax ~ '^(RS)?[0-9]{9}$' THEN v_tax:=regexp_replace(v_tax,'^RS','');
   ELSIF p_id IS NULL OR v_old_key IS DISTINCT FROM v_key OR v_old_tax IS DISTINCT FROM v_tax THEN
      RAISE EXCEPTION 'Invalid local tax identifier format' USING ERRCODE='22023';
   END IF;
 END IF;
 p_data:=jsonb_set(jsonb_set(p_data,'{country}',to_jsonb(v_country)),'{vat}',to_jsonb(v_tax));
 -- Reuse the already accepted access, row lock, expected version, archive guard,
 -- assignee validation and audit write. A failure below rolls back the complete operation.
 v_id:=public.admin_v40_customer_save(p_id,p_version,p_data,p_assignee);
 UPDATE private.adm_v40_customers SET postal_code=btrim(p_preferences->>'postal_code'),
 preferred_language=p_preferences->>'preferred_language',preferred_currency=p_preferences->>'preferred_currency',
 relationship=p_preferences->>'relationship',contact_channel=p_preferences->>'contact_channel',interests=v_interests
 WHERE id=v_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer unavailable' USING ERRCODE='40001'; END IF;
 RETURN v_id;
END $$;

CREATE FUNCTION public.admin_v40_customer_list_international(p_query text,p_kind text,p_status text,p_country text,p_assignee text,p_relationship text,p_offset integer,p_limit integer)
RETURNS TABLE(id uuid,number text,kind text,name text,country text,registration text,city text,email text,phone text,archived boolean,assignee_label text,relationship text,preferred_language text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_query IS NULL OR length(p_query)>100 OR p_kind IS NULL OR p_kind NOT IN ('all','company','person')
 OR p_status IS NULL OR p_status NOT IN ('all','active','archived')
 OR p_country IS NULL OR p_country NOT IN ('all','BG','GR','RS','other')
 OR p_assignee IS NULL OR (p_assignee NOT IN ('all','unassigned') AND p_assignee !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
 OR p_relationship IS NULL OR p_relationship NOT IN ('all','prospect','customer','partner')
 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 51 THEN RAISE EXCEPTION 'Invalid filter' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT c.id,c.number::text,c.kind,c.name,c.country,c.registration,c.city,c.email,c.phone,c.archived,
 private.adm_v40_assignee_label(c.assignee),c.relationship,c.preferred_language
 FROM private.adm_v40_customers c
 WHERE (p_kind='all' OR c.kind=p_kind) AND (p_status='all' OR c.archived=(p_status='archived'))
 AND (p_country='all' OR private.adm_v40_hf01_country_key(c.country)=p_country OR (p_country='other' AND private.adm_v40_hf01_country_key(c.country) LIKE 'other:%'))
 AND (p_assignee='all' OR (p_assignee='unassigned' AND c.assignee IS NULL) OR c.assignee::text=lower(p_assignee))
 AND (p_relationship='all' OR c.relationship=p_relationship)
 AND (btrim(p_query)='' OR strpos(lower(concat_ws(' ',c.name,c.country,c.registration,c.vat,c.city,c.postal_code,c.email,c.phone,c.number::text,'КЛ-'||lpad(c.number::text,greatest(6,length(c.number::text)),'0'))),lower(btrim(p_query)))>0
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(c.contacts) x(value) WHERE strpos(lower(concat_ws(' ',x.value->>'name',x.value->>'email',x.value->>'phone')),lower(btrim(p_query)))>0))
 ORDER BY c.name,c.id OFFSET p_offset LIMIT p_limit;
END $$;

-- Advisory duplicate suggestions; exact name, primary email or primary phone after
-- stripping punctuation. No matching by empty fields, no automatic merge or blocking.
CREATE FUNCTION public.admin_v40_customer_duplicates(p_id uuid,p_name text,p_email text,p_phone text)
RETURNS TABLE(id uuid,number text,name text,archived boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_digits text;
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 180 OR p_email IS NULL OR length(p_email)>254 OR p_phone IS NULL OR length(p_phone)>60 THEN RAISE EXCEPTION 'Invalid search' USING ERRCODE='22023'; END IF;
 v_digits:=regexp_replace(p_phone,'[^0-9]','','g');
 -- Do not repeatedly warn when editing only preferences/address of an existing record.
 IF p_id IS NOT NULL AND EXISTS(SELECT 1 FROM private.adm_v40_customers c WHERE c.id=p_id
   AND lower(btrim(c.name))=lower(btrim(p_name)) AND lower(btrim(c.email))=lower(btrim(p_email))
   AND regexp_replace(c.phone,'[^0-9]','','g')=v_digits) THEN RETURN; END IF;
 RETURN QUERY SELECT c.id,c.number::text,c.name,c.archived FROM private.adm_v40_customers c
 WHERE c.id IS DISTINCT FROM p_id AND
 (lower(btrim(c.name))=lower(btrim(p_name)) OR (btrim(p_email)<>'' AND lower(btrim(c.email))=lower(btrim(p_email)))
 OR (length(v_digits)>=7 AND regexp_replace(c.phone,'[^0-9]','','g')=v_digits))
 ORDER BY c.archived,c.name,c.id LIMIT 5;
END $$;

REVOKE ALL ON FUNCTION private.adm_v40_hf01_country_key(text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.admin_v40_customer_save_international(uuid,integer,jsonb,uuid,jsonb),
 public.admin_v40_customer_list_international(text,text,text,text,text,text,integer,integer),
 public.admin_v40_customer_duplicates(uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v40_customer_save_international(uuid,integer,jsonb,uuid,jsonb),
 public.admin_v40_customer_list_international(text,text,text,text,text,text,integer,integer),
 public.admin_v40_customer_duplicates(uuid,text,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
