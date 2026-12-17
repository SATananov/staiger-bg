-- ADM-V3, step 2. Candidate for database review, not automatically installed.
-- Requires committed step 1 and existing Cloud Foundation authorization.
BEGIN;
DO $$
BEGIN
 IF to_regprocedure('private.is_super_admin_identity(uuid)') IS NULL OR
    to_regprocedure('private.user_has_role(uuid,public.user_role)') IS NULL THEN
   RAISE EXCEPTION 'Cloud Foundation authorization is required';
 END IF;
END $$;

CREATE TABLE private.adm_v3_staff_presence (
 user_id uuid PRIMARY KEY REFERENCES private.profiles(user_id) ON DELETE CASCADE,
 last_seen timestamptz NOT NULL
);
CREATE TABLE private.adm_v3_visitor_presence (
 day date NOT NULL,
 bucket integer NOT NULL CHECK(bucket BETWEEN 0 AND 16383),
 last_seen timestamptz NOT NULL,
 PRIMARY KEY(day,bucket)
);
CREATE TABLE private.adm_v3_register (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 direction text NOT NULL CHECK(direction IN ('incoming','outgoing')),
 number text NOT NULL CHECK(length(btrim(number)) BETWEEN 1 AND 80),
 document_date date NOT NULL,
 subject text NOT NULL CHECK(length(btrim(subject)) BETWEEN 1 AND 300),
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','processing','completed')),
 assigned_to uuid REFERENCES private.profiles(user_id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1 CHECK(version > 0),
 UNIQUE(direction,number,document_date)
);
CREATE INDEX adm_v3_register_assignee_idx ON private.adm_v3_register(assigned_to,document_date DESC);
ALTER TABLE private.adm_v3_staff_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.adm_v3_visitor_presence ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.adm_v3_register ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.adm_v3_staff_presence, private.adm_v3_visitor_presence, private.adm_v3_register FROM PUBLIC,anon,authenticated,service_role;

-- All effective staff roles must be explicit, not inferred from arbitrary profiles.
CREATE FUNCTION private.adm_v3_active_staff(p_user uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
 SELECT private.user_has_role(p_user,'owner') OR private.user_has_role(p_user,'admin')
 OR private.user_has_role(p_user,'editor') OR private.user_has_role(p_user,'clerk')
 OR private.user_has_role(p_user,'employee')
$$;
REVOKE ALL ON FUNCTION private.adm_v3_active_staff(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_v3_staff_list()
RETURNS TABLE(user_id uuid,display_name text,email text,roles public.user_role[],disabled_at timestamptz,is_system_admin boolean,online boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT p.user_id,p.display_name,u.email::text,
   ARRAY(SELECT r.role FROM private.user_roles r WHERE r.user_id=p.user_id ORDER BY r.role),
   p.disabled_at,private.is_super_admin_identity(p.user_id),
   private.adm_v3_active_staff(p.user_id) AND coalesce(s.last_seen >= now()-interval '5 minutes',false)
 FROM private.profiles p LEFT JOIN auth.users u ON u.id=p.user_id
 LEFT JOIN private.adm_v3_staff_presence s ON s.user_id=p.user_id
 ORDER BY private.is_super_admin_identity(p.user_id) DESC,p.created_at DESC;
END $$;

CREATE FUNCTION public.admin_v3_staff_heartbeat()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','') <> 'aal2' OR NOT private.adm_v3_active_staff(auth.uid()) THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 INSERT INTO private.adm_v3_staff_presence AS s(user_id,last_seen) VALUES(auth.uid(),now())
 ON CONFLICT(user_id) DO UPDATE SET last_seen=excluded.last_seen WHERE s.last_seen < now()-interval '20 seconds';
END $$;

-- Only the server service role can write anonymous, bounded daily buckets.
CREATE FUNCTION public.admin_v3_visitor_heartbeat(p_bucket integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_day date := (now() AT TIME ZONE 'Europe/Sofia')::date;
BEGIN
 IF coalesce(auth.role(),'') <> 'service_role' OR p_bucket IS NULL OR p_bucket NOT BETWEEN 0 AND 16383 THEN
   RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 INSERT INTO private.adm_v3_visitor_presence AS s(day,bucket,last_seen) VALUES(v_day,p_bucket,now())
 ON CONFLICT(day,bucket) DO UPDATE SET last_seen=excluded.last_seen WHERE s.last_seen < now()-interval '20 seconds';
 DELETE FROM private.adm_v3_visitor_presence WHERE day < v_day-1;
END $$;

CREATE FUNCTION public.admin_v3_activity_summary()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_day date := (now() AT TIME ZONE 'Europe/Sofia')::date;
BEGIN
 IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object(
   'staffTotal',(SELECT count(*) FROM private.profiles p WHERE private.adm_v3_active_staff(p.user_id)),
   'staffOnline',(SELECT count(*) FROM private.adm_v3_staff_presence s WHERE s.last_seen >= now()-interval '5 minutes' AND private.adm_v3_active_staff(s.user_id)),
   'visitorsOnline',(SELECT count(DISTINCT b.bucket) FROM private.adm_v3_visitor_presence b WHERE b.last_seen >= now()-interval '5 minutes'),
   'visitorsToday',(SELECT count(*) FROM private.adm_v3_visitor_presence b WHERE b.day=v_day)
 );
END $$;

CREATE FUNCTION public.admin_v3_register_list()
RETURNS TABLE(id uuid,direction text,number text,document_date date,subject text,status text,assigned_to uuid,assignee text,version integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_manage boolean := private.has_role('owner') OR private.has_role('clerk');
BEGIN
 IF NOT v_manage AND NOT private.has_role('employee') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT r.id,r.direction,r.number,r.document_date,r.subject,r.status,r.assigned_to,
   coalesce(nullif(p.display_name,''),u.email::text),r.version
 FROM private.adm_v3_register r LEFT JOIN private.profiles p ON p.user_id=r.assigned_to
 LEFT JOIN auth.users u ON u.id=r.assigned_to
 WHERE v_manage OR r.assigned_to=auth.uid()
 ORDER BY r.document_date DESC,r.created_at DESC,r.id LIMIT 200;
END $$;

CREATE FUNCTION public.admin_v3_registry_assignees()
RETURNS TABLE(user_id uuid,label text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT (private.has_role('owner') OR private.has_role('clerk')) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT p.user_id,coalesce(nullif(p.display_name,''),u.email::text,'Без име')
 FROM private.profiles p JOIN auth.users u ON u.id=p.user_id
 WHERE p.disabled_at IS NULL AND NOT private.is_super_admin_identity(p.user_id)
 AND EXISTS(SELECT 1 FROM private.user_roles r WHERE r.user_id=p.user_id AND r.role='employee')
 ORDER BY 2,p.user_id;
END $$;

CREATE FUNCTION public.admin_v3_register_create(p_direction text,p_number text,p_date date,p_subject text,p_assigned_to uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT (private.has_role('owner') OR private.has_role('clerk')) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_assigned_to IS NOT NULL AND (private.is_super_admin_identity(p_assigned_to) OR NOT private.user_has_role(p_assigned_to,'employee')) THEN
   RAISE EXCEPTION 'Assignee not eligible' USING ERRCODE='22023';
 END IF;
 INSERT INTO private.adm_v3_register(direction,number,document_date,subject,assigned_to)
 VALUES(p_direction,btrim(p_number),p_date,btrim(p_subject),p_assigned_to) RETURNING id INTO v_id;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id) VALUES(auth.uid(),'register_created','private.adm_v3_register',v_id);
 RETURN v_id;
END $$;

CREATE FUNCTION public.admin_v3_register_update(p_id uuid,p_status text,p_assigned_to uuid,p_version integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT (private.has_role('owner') OR private.has_role('clerk')) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_assigned_to IS NOT NULL AND (private.is_super_admin_identity(p_assigned_to) OR NOT private.user_has_role(p_assigned_to,'employee')) THEN
   RAISE EXCEPTION 'Assignee not eligible' USING ERRCODE='22023';
 END IF;
 UPDATE private.adm_v3_register SET status=p_status,assigned_to=p_assigned_to,version=version+1,updated_at=now()
 WHERE id=p_id AND version=p_version;
 IF NOT FOUND THEN RAISE EXCEPTION 'Record changed or not found' USING ERRCODE='40001'; END IF;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id,metadata)
 VALUES(auth.uid(),'register_updated','private.adm_v3_register',p_id,jsonb_build_object('status',p_status,'assigned_to',p_assigned_to));
END $$;

REVOKE ALL ON FUNCTION public.admin_v3_staff_list(),public.admin_v3_staff_heartbeat(),public.admin_v3_activity_summary(),public.admin_v3_register_list(),public.admin_v3_registry_assignees(),public.admin_v3_register_create(text,text,date,text,uuid),public.admin_v3_register_update(uuid,text,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v3_staff_list(),public.admin_v3_staff_heartbeat(),public.admin_v3_activity_summary(),public.admin_v3_register_list(),public.admin_v3_registry_assignees(),public.admin_v3_register_create(text,text,date,text,uuid),public.admin_v3_register_update(uuid,text,uuid,integer) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_v3_visitor_heartbeat(integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v3_visitor_heartbeat(integer) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
