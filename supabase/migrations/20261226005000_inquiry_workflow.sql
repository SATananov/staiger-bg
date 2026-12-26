BEGIN;
CREATE TABLE private.business_enquiry_work (
 enquiry_id uuid PRIMARY KEY REFERENCES private.public_business_enquiries(id),
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','processing','answered','closed')),
 version integer NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.business_enquiry_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 enquiry_id uuid NOT NULL REFERENCES private.public_business_enquiries(id),
 actor uuid NOT NULL,
 status text NOT NULL CHECK(status IN ('new','processing','answered','closed')),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=4000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON private.business_enquiry_events(enquiry_id,created_at);
ALTER TABLE private.business_enquiry_work ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.business_enquiry_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.business_enquiry_work,private.business_enquiry_events FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_business_inquiries(p_action text,p_id uuid,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb; current_version integer; new_status text; note_text text;
 filter_status text; filter_kind text; q text; off integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_action='list' THEN
  filter_status:=coalesce(p_data->>'status','all'); filter_kind:=coalesce(p_data->>'kind','all');
  q:=left(coalesce(p_data->>'query',''),100);
  off:=least(100000,greatest(0,coalesce((p_data->>'offset')::integer,0)));
  WITH filtered AS (
   SELECT b.id,b.number,b.kind,b.payload,b.created_at,b.listing_id,l.listing_code,
    coalesce(w.status,'new') AS status,coalesce(w.version,0) AS version
   FROM private.public_business_enquiries b
   LEFT JOIN private.business_enquiry_work w ON w.enquiry_id=b.id
   LEFT JOIN public.listings l ON l.id=b.listing_id
   WHERE (filter_status='all' OR coalesce(w.status,'new')=filter_status)
    AND (filter_kind='all' OR b.kind=filter_kind)
    AND (q='' OR strpos(lower(coalesce(b.payload->>'name','')||' '||coalesce(b.payload->>'email','')||' '||coalesce(b.payload->>'phone','')||' '||b.number::text),lower(q))>0)
  ), page AS (SELECT * FROM filtered ORDER BY created_at DESC,id DESC LIMIT 50 OFFSET off)
  SELECT jsonb_build_object('total',(SELECT count(*) FROM filtered),
   'rows',coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY created_at DESC,id DESC) FROM page),'[]'::jsonb)) INTO result;
  RETURN result;
 ELSIF p_action='read' THEN
  SELECT to_jsonb(x) INTO result FROM (
   SELECT b.id,b.number,b.kind,b.payload,b.created_at,b.listing_id,l.listing_code,
    coalesce(w.status,'new') AS status,coalesce(w.version,0) AS version
   FROM private.public_business_enquiries b LEFT JOIN private.business_enquiry_work w ON w.enquiry_id=b.id
   LEFT JOIN public.listings l ON l.id=b.listing_id WHERE b.id=p_id
  ) x;
  IF result IS NULL THEN RETURN NULL; END IF;
  RETURN result||jsonb_build_object('events',coalesce((SELECT jsonb_agg(to_jsonb(e) ORDER BY e.created_at DESC,e.id)
   FROM private.business_enquiry_events e WHERE e.enquiry_id=p_id),'[]'::jsonb));
 ELSIF p_action='save' THEN
  new_status:=p_data->>'status'; note_text:=btrim(coalesce(p_data->>'note',''));
  IF new_status IS NULL OR new_status NOT IN ('new','processing','answered','closed') OR length(note_text)>4000
   OR p_data->>'version' IS NULL OR (p_data->>'version') !~ '^[0-9]{1,9}$' THEN
   RAISE EXCEPTION 'Invalid input' USING ERRCODE='22023'; END IF;
  PERFORM 1 FROM private.public_business_enquiries WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Not found' USING ERRCODE='P0002'; END IF;
  INSERT INTO private.business_enquiry_work(enquiry_id) VALUES(p_id) ON CONFLICT DO NOTHING;
  SELECT version INTO current_version FROM private.business_enquiry_work WHERE enquiry_id=p_id;
  IF current_version<>(p_data->>'version')::integer THEN RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
  UPDATE private.business_enquiry_work SET status=new_status,version=version+1,updated_at=now() WHERE enquiry_id=p_id;
  INSERT INTO private.business_enquiry_events(enquiry_id,actor,status,note) VALUES(p_id,auth.uid(),new_status,note_text);
  RETURN jsonb_build_object('saved',true);
 END IF;
 RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
END $$;
REVOKE ALL ON FUNCTION public.admin_business_inquiries(text,uuid,jsonb) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.admin_business_inquiries(text,uuid,jsonb) TO authenticated;
COMMIT;
