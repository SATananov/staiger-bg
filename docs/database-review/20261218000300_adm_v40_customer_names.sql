-- Optional customer display names. Review and apply once after HF02.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.admin_v40_customer_save_reference(uuid,integer,jsonb,uuid,jsonb)') IS NULL
 OR to_regprocedure('private.adm_v40_customer_allowed()') IS NULL THEN
  RAISE EXCEPTION 'ADM-V4.0-HF02 required';
 END IF;
END $$;

CREATE FUNCTION private.adm_v40_valid_customer_names(p_names jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
BEGIN
 IF jsonb_typeof(p_names) IS DISTINCT FROM 'object' THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(p_names) n(key,value)
  WHERE n.key NOT IN ('bg','en','el','sr') OR jsonb_typeof(n.value) IS DISTINCT FROM 'string'
  OR length(btrim(n.value#>>'{}')) NOT BETWEEN 1 AND 180
  OR length(n.value#>>'{}')>180 OR (n.value#>>'{}') ~ '[[:cntrl:]]') THEN RETURN false; END IF;
 RETURN true;
END $$;
ALTER TABLE private.adm_v40_customers ADD COLUMN localized_names jsonb NOT NULL DEFAULT '{}'::jsonb
 CHECK(private.adm_v40_valid_customer_names(localized_names));

CREATE FUNCTION public.admin_v40_customer_save_names(p_id uuid,p_version integer,p_data jsonb,p_assignee uuid,p_preferences jsonb,p_names jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF NOT private.adm_v40_valid_customer_names(p_names) THEN RAISE EXCEPTION 'Invalid names' USING ERRCODE='22023'; END IF;
 v_id:=public.admin_v40_customer_save_reference(p_id,p_version,p_data,p_assignee,p_preferences);
 UPDATE private.adm_v40_customers SET localized_names=p_names WHERE id=v_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer unavailable' USING ERRCODE='40001'; END IF;
 RETURN v_id;
END $$;

CREATE FUNCTION public.admin_v40_customer_list_names(p_query text,p_kind text,p_status text,p_country text,p_assignee text,p_relationship text,p_offset integer,p_limit integer)
RETURNS TABLE(id uuid,number text,kind text,name text,country text,registration text,city text,email text,phone text,archived boolean,assignee_label text,relationship text,preferred_language text,localized_names jsonb)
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
 private.adm_v40_assignee_label(c.assignee),c.relationship,c.preferred_language,c.localized_names
 FROM private.adm_v40_customers c
 WHERE (p_kind='all' OR c.kind=p_kind) AND (p_status='all' OR c.archived=(p_status='archived'))
 AND (p_country='all' OR private.adm_v40_hf01_country_key(c.country)=p_country OR (p_country='other' AND private.adm_v40_hf01_country_key(c.country) LIKE 'other:%'))
 AND (p_assignee='all' OR (p_assignee='unassigned' AND c.assignee IS NULL) OR c.assignee::text=lower(p_assignee))
 AND (p_relationship='all' OR c.relationship=p_relationship)
 AND (btrim(p_query)='' OR strpos(lower(concat_ws(' ',c.name,c.country,c.registration,c.vat,c.city,c.postal_code,c.email,c.phone,c.number::text,'КЛ-'||lpad(c.number::text,greatest(6,length(c.number::text)),'0'))),lower(btrim(p_query)))>0
 OR EXISTS(SELECT 1 FROM jsonb_each_text(c.localized_names) n(key,value) WHERE strpos(lower(n.value),lower(btrim(p_query)))>0)
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(c.contacts) x(value) WHERE strpos(lower(concat_ws(' ',x.value->>'name',x.value->>'email',x.value->>'phone')),lower(btrim(p_query)))>0))
 ORDER BY c.name,c.id OFFSET p_offset LIMIT p_limit;
END $$;

REVOKE ALL ON FUNCTION private.adm_v40_valid_customer_names(jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.admin_v40_customer_save_names(uuid,integer,jsonb,uuid,jsonb,jsonb),
 public.admin_v40_customer_list_names(text,text,text,text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v40_customer_save_names(uuid,integer,jsonb,uuid,jsonb,jsonb),
 public.admin_v40_customer_list_names(text,text,text,text,text,text,integer,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
