-- Allow owner-confirmed deletion of active or archived customers.
-- Existing dependency and audit safeguards remain in force.
BEGIN;
DO $$ BEGIN
 IF to_regprocedure('public.admin_v40_customer_delete(uuid,integer,text)') IS NULL THEN
  RAISE EXCEPTION 'ADM-V4.0-HF02 required';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.admin_v40_customer_delete(p_id uuid,p_version integer,p_number text)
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
 WHERE c.id=p_id AND c.version=p_version FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer changed or unavailable' USING ERRCODE='40001'; END IF;
 IF p_number IS DISTINCT FROM v_number THEN RAISE EXCEPTION 'Invalid confirmation' USING ERRCODE='22023'; END IF;
 IF EXISTS(SELECT 1 FROM pg_constraint WHERE contype='f' AND confrelid='private.adm_v40_customers'::regclass) THEN
  RAISE EXCEPTION 'Dependent modules require review' USING ERRCODE='23503';
 END IF;
 DELETE FROM private.adm_v40_customers WHERE id=p_id;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id)
 VALUES(auth.uid(),'customer_deleted','private.adm_v40_customers',p_id);
END $$;
REVOKE ALL ON FUNCTION public.admin_v40_customer_delete(uuid,integer,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v40_customer_delete(uuid,integer,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
