BEGIN;
CREATE TABLE private.adm_test_employees (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
 department text NOT NULL CHECK (char_length(btrim(department)) BETWEEN 1 AND 100),
 active boolean NOT NULL DEFAULT true,
 created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.adm_test_employees ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_test_employees FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.admin_test_employee_directory(p_action text,p_id uuid,p_name text,p_title text,p_department text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.has_role('owner') IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='list' THEN
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name',name,'title',title,'department',department,'active',active)
   ORDER BY active DESC,name) FROM private.adm_test_employees),'[]'::jsonb);
 ELSIF p_action='create' THEN
  IF coalesce(char_length(btrim(p_name)),0) NOT BETWEEN 1 AND 100
   OR coalesce(char_length(btrim(p_title)),0) NOT BETWEEN 1 AND 100
   OR coalesce(char_length(btrim(p_department)),0) NOT BETWEEN 1 AND 100 THEN
   RAISE EXCEPTION 'Invalid employee' USING ERRCODE='22023'; END IF;
  INSERT INTO private.adm_test_employees(name,title,department,created_by)
   VALUES(btrim(p_name),btrim(p_title),btrim(p_department),auth.uid());
 ELSIF p_action IN ('activate','deactivate') THEN
  UPDATE private.adm_test_employees SET active=(p_action='activate') WHERE id=p_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Employee not found' USING ERRCODE='P0002'; END IF;
 ELSE RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
CREATE OR REPLACE FUNCTION public.admin_document_staff_directory()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE people jsonb;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2'
    OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 SELECT coalesce((
  SELECT jsonb_agg(jsonb_build_object('id',p.user_id,
   'name',coalesce(nullif(btrim(d.full_name),''),nullif(btrim(p.display_name),'')),
   'title',coalesce(d.job_title,'')) ORDER BY coalesce(d.full_name,p.display_name))
  FROM private.profiles p LEFT JOIN private.adm_v31_profile_details d ON d.user_id=p.user_id
  WHERE private.adm_v3_active_staff(p.user_id)
   AND (p.user_id=auth.uid() OR NOT private.is_super_admin_identity(p.user_id))
   AND coalesce(nullif(btrim(d.full_name),''),nullif(btrim(p.display_name),'')) IS NOT NULL
 ),'[]'::jsonb) INTO people;
 RETURN people||coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name','ТЕСТ · '||name,'title',title) ORDER BY name)
  FROM private.adm_test_employees WHERE active),'[]'::jsonb);
END $$;


CREATE FUNCTION private.adm_block_test_employee_finalization() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
BEGIN
 IF NEW.state='final' AND OLD.state IS DISTINCT FROM NEW.state AND EXISTS(
  SELECT 1 FROM private.adm_rental_document_staff s
  CROSS JOIN LATERAL jsonb_array_elements(s.assignments) a
  JOIN private.adm_test_employees t ON t.id::text=a.value->>'id'
  WHERE s.document_id=NEW.id
 ) THEN RAISE EXCEPTION 'Remove test employees before finalizing' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER adm_no_test_employee_finalization BEFORE UPDATE OF state ON private.adm_rental_documents
 FOR EACH ROW EXECUTE FUNCTION private.adm_block_test_employee_finalization();
REVOKE ALL ON FUNCTION private.adm_block_test_employee_finalization() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.admin_test_employee_directory(text,uuid,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_test_employee_directory(text,uuid,text,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
