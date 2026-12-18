-- ADM-V4.0-HF02: additive customer address region and controlled deletion.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.admin_v40_customer_save_international(uuid,integer,jsonb,uuid,jsonb)') IS NULL
 OR to_regprocedure('private.adm_v40_customer_allowed()') IS NULL THEN
  RAISE EXCEPTION 'ADM-V4.0-HF01 required';
 END IF;
END $$;
ALTER TABLE private.adm_v40_customers ADD COLUMN region text NOT NULL DEFAULT ''
 CHECK(length(region)<=100 AND region !~ '[[:cntrl:]]');

CREATE FUNCTION public.admin_v40_customer_save_reference(p_id uuid,p_version integer,p_data jsonb,p_assignee uuid,p_preferences jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_id uuid; v_region text;
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_preferences->'region') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'Invalid region' USING ERRCODE='22023'; END IF;
 v_region:=btrim(p_preferences->>'region');
 IF length(v_region)>100 OR v_region ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'Invalid region' USING ERRCODE='22023'; END IF;
 v_id:=public.admin_v40_customer_save_international(p_id,p_version,p_data,p_assignee,p_preferences-'region');
 UPDATE private.adm_v40_customers SET region=v_region WHERE id=v_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer unavailable' USING ERRCODE='40001'; END IF;
 RETURN v_id;
END $$;

-- Only archived records, owner + AAL2, explicit matching customer number.
-- Block deletion if any foreign key references this table, even when empty.
-- This conservative guard must be reviewed when dependent modules are introduced.
CREATE FUNCTION public.admin_v40_customer_delete(p_id uuid,p_version integer,p_number text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_number text;
BEGIN
 IF NOT private.adm_v40_customer_allowed() OR private.user_has_role(auth.uid(),'owner') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_id IS NULL OR p_version IS NULL OR p_version NOT BETWEEN 1 AND 2147483647 OR p_number IS NULL THEN
  RAISE EXCEPTION 'Invalid confirmation' USING ERRCODE='22023';
 END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE MODE;
 IF NOT private.adm_v40_customer_allowed() OR private.user_has_role(auth.uid(),'owner') IS DISTINCT FROM true THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 LOCK TABLE private.adm_v40_customers IN SHARE ROW EXCLUSIVE MODE;
 SELECT c.number::text INTO v_number FROM private.adm_v40_customers c
 WHERE c.id=p_id AND c.version=p_version AND c.archived FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Archived customer changed or unavailable' USING ERRCODE='40001'; END IF;
 IF p_number IS DISTINCT FROM v_number THEN RAISE EXCEPTION 'Invalid confirmation' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid='private.adm_v40_customers'::regclass) THEN
  RAISE EXCEPTION 'Dependent modules require review' USING ERRCODE='23503';
 END IF;
 DELETE FROM private.adm_v40_customers WHERE id=p_id;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id)
 VALUES(auth.uid(),'customer_deleted','private.adm_v40_customers',p_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_v40_customer_save_reference(uuid,integer,jsonb,uuid,jsonb),
 public.admin_v40_customer_delete(uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v40_customer_save_reference(uuid,integer,jsonb,uuid,jsonb),
 public.admin_v40_customer_delete(uuid,integer,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
