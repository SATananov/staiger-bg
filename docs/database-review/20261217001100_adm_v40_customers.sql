-- ADM-V4.0: private customer registry, additive only. Review before execution.
BEGIN;
DO $$ BEGIN
 IF to_regclass('private.adm_v32_company_settings') IS NULL OR
    to_regprocedure('public.admin_v33_company_settings()') IS NULL OR
    to_regprocedure('private.user_has_role(uuid,public.user_role)') IS NULL THEN
   RAISE EXCEPTION 'ADM-V3.3 required';
 END IF;
END $$;

CREATE TABLE private.adm_v40_customers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 kind text NOT NULL CHECK(kind IN ('company','person')),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 180),
 country text NOT NULL CHECK(length(btrim(country)) BETWEEN 1 AND 100),
 registration text NOT NULL DEFAULT '' CHECK(length(registration)<=40),
 vat text NOT NULL DEFAULT '' CHECK(length(vat)<=40),
 representative text NOT NULL DEFAULT '' CHECK(length(representative)<=160),
 city text NOT NULL DEFAULT '' CHECK(length(city)<=100),
 address text NOT NULL DEFAULT '' CHECK(length(address)<=300),
 email text NOT NULL DEFAULT '' CHECK(length(email)<=254),
 phone text NOT NULL DEFAULT '' CHECK(length(phone)<=60),
 notes text NOT NULL DEFAULT '' CHECK(length(notes)<=3000),
 assignee uuid REFERENCES private.profiles(user_id) ON DELETE RESTRICT,
 contacts jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(contacts)='array'),
 archived boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(kind='company' OR (registration='' AND vat='' AND representative=''))
);
-- Keep registration identity reserved when archived; no automatic merging.
CREATE UNIQUE INDEX adm_v40_customer_registration_unique ON private.adm_v40_customers
 (lower(btrim(country)),upper(btrim(registration))) WHERE kind='company' AND registration<>'';
CREATE INDEX adm_v40_customer_list_idx ON private.adm_v40_customers(archived,name,id);
ALTER TABLE private.adm_v40_customers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.adm_v40_customers FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE private.adm_v40_customers_number_seq FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.adm_v40_customer_allowed()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
 SELECT auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'aal','')='aal2'
 AND (private.has_role('owner') OR private.has_role('admin'))
$$;
CREATE FUNCTION private.adm_v40_assignee_label(p_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET search_path=pg_catalog,private,auth,public AS $$
 SELECT CASE WHEN p_id IS NULL THEN NULL
 WHEN private.is_super_admin_identity(p_id) THEN 'Главен администратор'
 ELSE coalesce((SELECT coalesce(nullif(p.display_name,''),u.email::text,'Без име')
 || CASE WHEN private.user_has_role(p_id,'owner') OR private.user_has_role(p_id,'admin') THEN '' ELSE ' (недостъпен)' END
 FROM private.profiles p LEFT JOIN auth.users u ON u.id=p.user_id WHERE p.user_id=p_id),'Недостъпен служител') END
$$;

-- Validate the same bounded fields on the database boundary, including every contact.
CREATE FUNCTION private.adm_v40_check_customer(p_data jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE v_key text; v_limit integer; v_text text; c jsonb;
BEGIN
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid customer' USING ERRCODE='22023'; END IF;
 FOR v_key,v_limit IN SELECT * FROM (VALUES ('name',180),('country',100),('registration',40),('vat',40),('representative',160),('city',100),('address',300),('email',254),('phone',60),('notes',3000)) AS fields(k,n)
 LOOP
   v_text:=p_data->>v_key;
   IF jsonb_typeof(p_data->v_key) IS DISTINCT FROM 'string' OR length(v_text)>v_limit
      OR (v_key<>'notes' AND v_text ~ '[[:cntrl:]]') THEN RAISE EXCEPTION 'Invalid customer field' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF p_data->>'kind' IS NULL OR p_data->>'kind' NOT IN ('company','person')
 OR btrim(p_data->>'name')='' OR btrim(p_data->>'country')=''
 OR (p_data->>'email'<>'' AND p_data->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')
 OR (p_data->>'kind'='person' AND (p_data->>'registration'<>'' OR p_data->>'vat'<>'' OR p_data->>'representative'<>''))
 OR (p_data->>'registration'<>'' AND p_data->>'registration' !~ '^[A-Z0-9][A-Z0-9 ./-]*$')
 OR (p_data->>'vat'<>'' AND p_data->>'vat' !~ '^[A-Z0-9][A-Z0-9 ./-]*$')
 OR (lower(btrim(p_data->>'country'))='българия' AND ((p_data->>'registration'<>'' AND p_data->>'registration' !~ '^([0-9]{9}|[0-9]{13})$')
 OR (p_data->>'vat'<>'' AND p_data->>'vat' !~ '^BG[0-9]{9,10}$'))) THEN
   RAISE EXCEPTION 'Invalid customer fields' USING ERRCODE='22023';
 END IF;
 IF jsonb_typeof(p_data->'contacts') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid contacts' USING ERRCODE='22023'; END IF;
 IF jsonb_array_length(p_data->'contacts')>5 THEN RAISE EXCEPTION 'Too many contacts' USING ERRCODE='22023'; END IF;
 FOR c IN SELECT value FROM jsonb_array_elements(p_data->'contacts') LOOP
   IF jsonb_typeof(c) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Invalid contact' USING ERRCODE='22023'; END IF;
   IF (SELECT count(*) FROM jsonb_object_keys(c))<>4 THEN RAISE EXCEPTION 'Invalid contact fields' USING ERRCODE='22023'; END IF;
   FOR v_key,v_limit IN SELECT * FROM (VALUES('name',160),('position',100),('email',254),('phone',60)) AS fields(k,n) LOOP
     v_text:=c->>v_key;
     IF jsonb_typeof(c->v_key) IS DISTINCT FROM 'string' OR length(v_text)>v_limit OR v_text ~ '[[:cntrl:]]' THEN RAISE EXCEPTION 'Invalid contact field' USING ERRCODE='22023'; END IF;
   END LOOP;
   IF btrim(c->>'name')='' OR (c->>'email'<>'' AND c->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN RAISE EXCEPTION 'Invalid contact' USING ERRCODE='22023'; END IF;
 END LOOP;
END $$;

CREATE FUNCTION public.admin_v40_customer_list(p_query text,p_kind text,p_status text,p_offset integer,p_limit integer)
RETURNS TABLE(id uuid,number text,kind text,name text,country text,registration text,city text,email text,phone text,archived boolean,assignee_label text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_query IS NULL OR length(p_query)>100 OR p_kind IS NULL OR p_kind NOT IN ('all','company','person')
 OR p_status IS NULL OR p_status NOT IN ('all','active','archived') OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 51 THEN RAISE EXCEPTION 'Invalid filter' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT c.id,c.number::text,c.kind,c.name,c.country,c.registration,c.city,c.email,c.phone,c.archived,private.adm_v40_assignee_label(c.assignee)
 FROM private.adm_v40_customers c
 WHERE (p_kind='all' OR c.kind=p_kind) AND (p_status='all' OR c.archived=(p_status='archived'))
 AND (btrim(p_query)='' OR strpos(lower(concat_ws(' ',c.name,c.registration,c.vat,c.city,c.email,c.phone,c.number::text,'КЛ-'||lpad(c.number::text,greatest(6,length(c.number::text)),'0'))),lower(btrim(p_query)))>0
 OR EXISTS(SELECT 1 FROM jsonb_array_elements(c.contacts) x(value) WHERE strpos(lower(concat_ws(' ',x.value->>'name',x.value->>'email',x.value->>'phone')),lower(btrim(p_query)))>0))
 ORDER BY c.name,c.id OFFSET p_offset LIMIT p_limit;
END $$;
CREATE FUNCTION public.admin_v40_customer_detail(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN (SELECT to_jsonb(c)||jsonb_build_object('number',c.number::text,'assignee_label',private.adm_v40_assignee_label(c.assignee))
 FROM private.adm_v40_customers c WHERE c.id=p_id);
END $$;

CREATE FUNCTION public.admin_v40_customer_assignees()
RETURNS TABLE(user_id uuid,label text) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT p.user_id,private.adm_v40_assignee_label(p.user_id)
 FROM private.profiles p WHERE NOT private.is_super_admin_identity(p.user_id)
 AND (private.user_has_role(p.user_id,'owner') OR private.user_has_role(p.user_id,'admin')) ORDER BY 2,p.user_id;
END $$;

CREATE FUNCTION public.admin_v40_customer_save(p_id uuid,p_version integer,p_data jsonb,p_assignee uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
DECLARE v_id uuid; v_old_assignee uuid; v_action text;
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM private.adm_v40_check_customer(p_data);
 IF (p_id IS NULL AND p_version IS NOT NULL) OR (p_id IS NOT NULL AND (p_version IS NULL OR p_version NOT BETWEEN 1 AND 2147483646)) THEN RAISE EXCEPTION 'Invalid version' USING ERRCODE='22023'; END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE MODE;
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_id IS NOT NULL THEN
   SELECT c.assignee INTO v_old_assignee FROM private.adm_v40_customers c WHERE c.id=p_id AND c.version=p_version AND NOT c.archived FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Customer changed or unavailable' USING ERRCODE='40001'; END IF;
 END IF;
 IF p_assignee IS NOT NULL AND (p_id IS NULL OR p_assignee IS DISTINCT FROM v_old_assignee)
 AND (private.is_super_admin_identity(p_assignee) OR NOT (private.user_has_role(p_assignee,'owner') OR private.user_has_role(p_assignee,'admin'))) THEN
   RAISE EXCEPTION 'Invalid assignee' USING ERRCODE='22023';
 END IF;
 IF p_id IS NULL THEN
   INSERT INTO private.adm_v40_customers(kind,name,country,registration,vat,representative,city,address,email,phone,notes,assignee,contacts)
   VALUES(p_data->>'kind',btrim(p_data->>'name'),btrim(p_data->>'country'),p_data->>'registration',p_data->>'vat',btrim(p_data->>'representative'),btrim(p_data->>'city'),btrim(p_data->>'address'),btrim(p_data->>'email'),btrim(p_data->>'phone'),btrim(p_data->>'notes'),p_assignee,p_data->'contacts')
   RETURNING id INTO v_id;
   v_action:='customer_created';
 ELSE
   UPDATE private.adm_v40_customers SET kind=p_data->>'kind',name=btrim(p_data->>'name'),country=btrim(p_data->>'country'),
   registration=p_data->>'registration',vat=p_data->>'vat',representative=btrim(p_data->>'representative'),city=btrim(p_data->>'city'),
   address=btrim(p_data->>'address'),email=btrim(p_data->>'email'),phone=btrim(p_data->>'phone'),notes=btrim(p_data->>'notes'),
   assignee=p_assignee,contacts=p_data->'contacts',version=version+1,updated_at=now()
   WHERE id=p_id AND version=p_version AND NOT archived RETURNING id INTO v_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'Customer changed or unavailable' USING ERRCODE='40001'; END IF;
   v_action:='customer_updated';
 END IF;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id) VALUES(auth.uid(),v_action,'private.adm_v40_customers',v_id);
 RETURN v_id;
END $$;

CREATE FUNCTION public.admin_v40_customer_archive(p_id uuid,p_version integer,p_archived boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR p_version IS NULL OR p_version NOT BETWEEN 1 AND 2147483646 OR p_archived IS NULL THEN RAISE EXCEPTION 'Invalid state' USING ERRCODE='22023'; END IF;
 LOCK TABLE private.profiles,private.user_roles IN SHARE MODE;
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 UPDATE private.adm_v40_customers SET archived=p_archived,version=version+1,updated_at=now()
 WHERE id=p_id AND version=p_version AND archived IS DISTINCT FROM p_archived;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer changed or unavailable' USING ERRCODE='40001'; END IF;
 INSERT INTO private.audit_events(actor_id,action,entity_type,entity_id)
 VALUES(auth.uid(),CASE WHEN p_archived THEN 'customer_archived' ELSE 'customer_restored' END,'private.adm_v40_customers',p_id);
END $$;

CREATE FUNCTION public.admin_v40_customer_history(p_id uuid,p_offset integer,p_limit integer)
RETURNS TABLE(event_id text,occurred_at timestamptz,actor_label text,action_label text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,private,auth,public AS $$
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 51 THEN RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023'; END IF;
 RETURN QUERY SELECT a.id::text,a.occurred_at,
 CASE WHEN a.actor_id=auth.uid() THEN 'Вие' WHEN private.is_super_admin_identity(a.actor_id) THEN 'Главен администратор'
 ELSE coalesce(nullif(p.display_name,''),'Служител') END,
 CASE a.action WHEN 'customer_created' THEN 'Създаден клиент' WHEN 'customer_updated' THEN 'Обновени данни'
 WHEN 'customer_archived' THEN 'Архивиран клиент' WHEN 'customer_restored' THEN 'Възстановен клиент' END
 FROM private.audit_events a LEFT JOIN private.profiles p ON p.user_id=a.actor_id
 WHERE a.entity_type='private.adm_v40_customers' AND a.entity_id=p_id
 AND a.action IN ('customer_created','customer_updated','customer_archived','customer_restored')
 ORDER BY a.occurred_at DESC,a.id DESC OFFSET p_offset LIMIT p_limit;
END $$;

REVOKE ALL ON FUNCTION private.adm_v40_customer_allowed(),private.adm_v40_assignee_label(uuid),private.adm_v40_check_customer(jsonb) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.admin_v40_customer_list(text,text,text,integer,integer),public.admin_v40_customer_detail(uuid),public.admin_v40_customer_assignees(),
 public.admin_v40_customer_save(uuid,integer,jsonb,uuid),public.admin_v40_customer_archive(uuid,integer,boolean),public.admin_v40_customer_history(uuid,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v40_customer_list(text,text,text,integer,integer),public.admin_v40_customer_detail(uuid),public.admin_v40_customer_assignees(),
 public.admin_v40_customer_save(uuid,integer,jsonb,uuid),public.admin_v40_customer_archive(uuid,integer,boolean),public.admin_v40_customer_history(uuid,integer,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
