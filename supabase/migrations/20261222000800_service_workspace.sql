BEGIN;
CREATE TABLE private.adm_service_orders (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 version integer NOT NULL DEFAULT 1,
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','planned','in_progress','completed','cancelled')),
 mode text NOT NULL CHECK(mode IN ('workshop','mobile')),
 customer_id uuid NOT NULL,
 listing_id uuid,
 customer_name text NOT NULL,
 machine_name text NOT NULL,
 machine_code text NOT NULL,
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 technicians jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(technicians)='array'),
 created_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX adm_service_orders_updated ON private.adm_service_orders(updated_at DESC,id);
CREATE INDEX adm_service_orders_customer ON private.adm_service_orders(customer_id);
CREATE TABLE private.adm_service_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 order_id uuid NOT NULL REFERENCES private.adm_service_orders(id),
 action text NOT NULL, actor uuid NOT NULL, occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE private.adm_service_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.adm_service_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_service_orders,private.adm_service_events FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_service_workspace(p_action text,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,private,public,auth AS $$
DECLARE o private.adm_service_orders%ROWTYPE; customer jsonb; listing record; d jsonb; incoming jsonb;
 directory jsonb; a jsonb; person jsonb; assignments jsonb:='[]'::jsonb; uid uuid;
 target text; m text; start_at text; end_at text; actual_start text; actual_end text;
 result jsonb; action_name text; cid uuid; lid uuid; machine_label text; machine_code_value text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 d:=coalesce(p_data,'{}'::jsonb);
 IF jsonb_typeof(d)<>'object' THEN RAISE EXCEPTION 'Invalid data' USING ERRCODE='22023'; END IF;
 IF p_action='list' THEN
  IF coalesce(d->>'mode','all') NOT IN ('all','workshop','mobile') OR
     coalesce(d->>'state','all') NOT IN ('all','draft','planned','in_progress','completed','cancelled') THEN
   RAISE EXCEPTION 'Invalid filter' USING ERRCODE='22023'; END IF;
  SELECT jsonb_build_object('rows',coalesce(jsonb_agg(to_jsonb(x)-'rn' ORDER BY x.updated_at DESC,x.id DESC) FILTER(WHERE x.rn<=greatest(0,least(100000,coalesce((d->>'offset')::integer,0)))+50),'[]'::jsonb),'more',count(*)>50)
  INTO result FROM (
   SELECT z.id,z.number,z.version,z.state,z.mode,z.customer_name,z.machine_name,z.machine_code,z.details,z.updated_at,
    row_number() OVER(ORDER BY z.updated_at DESC,z.id DESC) rn
   FROM private.adm_service_orders z
   WHERE (coalesce(d->>'mode','all')='all' OR z.mode=d->>'mode')
    AND (coalesce(d->>'state','all')='all' OR z.state=d->>'state')
    AND (coalesce(d->>'day','')='' OR
     (left(z.details->>'planned_start',10)<=d->>'day' AND left(z.details->>'planned_end',10)>=d->>'day'))
    AND (coalesce(d->>'q','')='' OR strpos(lower(concat_ws(' ',z.number::text,'SRV-'||lpad(z.number::text,6,'0'),z.customer_name,z.machine_name,z.machine_code)),lower(left(d->>'q',100)))>0)
   ORDER BY z.updated_at DESC,z.id DESC LIMIT 51 OFFSET greatest(0,least(100000,coalesce((d->>'offset')::integer,0)))
  ) x;
  RETURN result;
 END IF;
 IF p_action='create' THEN
  m:=d->>'mode';
  IF m IS NULL OR m NOT IN ('workshop','mobile') THEN RAISE EXCEPTION 'Invalid mode' USING ERRCODE='22023'; END IF;
  cid:=nullif(d->>'customer_id','')::uuid;
  IF cid IS NULL THEN RAISE EXCEPTION 'Customer required' USING ERRCODE='22023'; END IF;
  customer:=public.admin_v40_customer_detail(cid);
  IF customer IS NULL OR customer->>'id' IS DISTINCT FROM cid::text OR coalesce((customer->>'archived')::boolean,false) THEN
   RAISE EXCEPTION 'Customer unavailable' USING ERRCODE='22023'; END IF;
  lid:=nullif(d->>'listing_id','')::uuid;
  IF lid IS NOT NULL THEN
   SELECT l.listing_code,coalesce(nullif(btrim(mach.model),''),l.listing_code) AS model INTO listing
    FROM public.listings l JOIN public.machines mach ON mach.id=l.machine_id
    WHERE l.id=lid AND l.deleted_at IS NULL AND l.publication_status='published' AND l.review_status='approved';
   IF NOT FOUND THEN RAISE EXCEPTION 'Machine unavailable' USING ERRCODE='22023'; END IF;
   machine_label:=listing.model; machine_code_value:=listing.listing_code;
  ELSE
   machine_label:=btrim(d->>'machine_name'); machine_code_value:=btrim(d->>'machine_code');
   IF coalesce(char_length(machine_label),0) NOT BETWEEN 1 AND 160 OR coalesce(char_length(machine_code_value),0) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'External machine required' USING ERRCODE='22023'; END IF;
  END IF;
  IF coalesce(char_length(btrim(d->>'symptoms')),0) NOT BETWEEN 1 AND 4000 THEN RAISE EXCEPTION 'Description required' USING ERRCODE='22023'; END IF;
  INSERT INTO private.adm_service_orders(mode,customer_id,listing_id,customer_name,machine_name,machine_code,details,created_by)
  VALUES(m,cid,lid,coalesce(nullif(customer->>'legal_name',''),customer->>'name'),machine_label,machine_code_value,
   jsonb_build_object('category','diagnostics','location','','planned_start','','planned_end','','actual_start','','actual_end','',
    'symptoms',btrim(d->>'symptoms'),'diagnosis','','work','','parts','','notes','','contact',''),auth.uid())
  RETURNING * INTO o;
  INSERT INTO private.adm_service_events(order_id,action,actor) VALUES(o.id,'create',auth.uid());
  RETURN to_jsonb(o);
 END IF;
 IF p_action NOT IN ('read','save','plan','start','complete','cancel') OR p_action IS NULL THEN
  RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 IF p_action='read' THEN
  SELECT * INTO o FROM private.adm_service_orders WHERE id=p_id;
 ELSE
  SELECT * INTO o FROM private.adm_service_orders WHERE id=p_id FOR UPDATE;
 END IF;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002'; END IF;
 IF p_action='read' THEN
  RETURN to_jsonb(o)||jsonb_build_object('events',coalesce((SELECT jsonb_agg(jsonb_build_object(
   'action',e.action,'at',e.occurred_at) ORDER BY e.id DESC) FROM private.adm_service_events e WHERE e.order_id=o.id),'[]'::jsonb));
 END IF;
 IF p_version IS NULL OR p_version<>o.version THEN RAISE EXCEPTION 'Version conflict' USING ERRCODE='40001'; END IF;
 IF o.state IN ('completed','cancelled') THEN RAISE EXCEPTION 'Order locked' USING ERRCODE='23514'; END IF;
 IF p_action='save' THEN
  IF coalesce(d->>'category','') NOT IN ('diagnostics','inspection','repair','maintenance','commissioning','other') THEN
   RAISE EXCEPTION 'Invalid category' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each_text(d) WHERE key NOT IN
   ('category','location','planned_start','planned_end','actual_start','actual_end','symptoms','diagnosis','work','parts','notes','contact','technicians')
   OR length(value)>8000) THEN RAISE EXCEPTION 'Invalid fields' USING ERRCODE='22023'; END IF;
  IF coalesce(btrim(d->>'symptoms'),'')='' THEN RAISE EXCEPTION 'Description required' USING ERRCODE='22023'; END IF;
  start_at:=coalesce(d->>'planned_start',''); end_at:=coalesce(d->>'planned_end','');
  actual_start:=coalesce(d->>'actual_start',''); actual_end:=coalesce(d->>'actual_end','');
  IF EXISTS(SELECT 1 FROM unnest(ARRAY[start_at,end_at,actual_start,actual_end]) v WHERE v<>'' AND v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$') THEN
   RAISE EXCEPTION 'Invalid date' USING ERRCODE='22023'; END IF;
  IF start_at<>'' THEN PERFORM start_at::timestamp; END IF;
  IF end_at<>'' THEN PERFORM end_at::timestamp; END IF;
  IF actual_start<>'' THEN PERFORM actual_start::timestamp; END IF;
  IF actual_end<>'' THEN PERFORM actual_end::timestamp; END IF;
  IF (start_at='' AND end_at<>'') OR (start_at<>'' AND end_at<>'' AND end_at::timestamp<=start_at::timestamp)
   OR (actual_start='' AND actual_end<>'') OR (actual_start<>'' AND actual_end<>'' AND actual_end::timestamp<=actual_start::timestamp) THEN
   RAISE EXCEPTION 'Invalid interval' USING ERRCODE='22023'; END IF;
  incoming:=coalesce(d->'technicians','[]'::jsonb);
  IF jsonb_typeof(incoming)<>'array' OR jsonb_array_length(incoming)>30 THEN RAISE EXCEPTION 'Invalid technicians' USING ERRCODE='22023'; END IF;
  directory:=public.admin_document_staff_directory();
  FOR a IN SELECT value FROM jsonb_array_elements(incoming) LOOP
   uid:=(a->>'id')::uuid;
   SELECT value INTO person FROM jsonb_array_elements(directory) WHERE value->>'id'=uid::text;
   IF NOT FOUND THEN
    SELECT value INTO person FROM jsonb_array_elements(o.technicians) WHERE value->>'id'=uid::text LIMIT 1;
    IF NOT FOUND THEN RAISE EXCEPTION 'Technician unavailable' USING ERRCODE='22023'; END IF;
   END IF;
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(assignments) x WHERE x->>'id'=uid::text) THEN
    RAISE EXCEPTION 'Duplicate technician' USING ERRCODE='22023'; END IF;
   IF coalesce(a->>'role','') NOT IN ('lead','technician') OR length(coalesce(a->>'note',''))>80
    OR coalesce(a->>'shift','') NOT IN ('','first','second','third','schedule','none') THEN
    RAISE EXCEPTION 'Invalid assignment' USING ERRCODE='22023'; END IF;
   IF coalesce(a->>'start','')<>'' OR coalesce(a->>'end','')<>'' THEN
    IF coalesce(a->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$'
     OR coalesce(a->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' THEN
     RAISE EXCEPTION 'Invalid technician period' USING ERRCODE='22023'; END IF;
    IF (a->>'end')::timestamp <= (a->>'start')::timestamp OR
     (start_at<>'' AND (a->>'start')::timestamp<start_at::timestamp) OR
     (end_at<>'' AND (a->>'end')::timestamp>end_at::timestamp) THEN
     RAISE EXCEPTION 'Technician period outside schedule' USING ERRCODE='22023'; END IF;
   END IF;
   assignments:=assignments||jsonb_build_array(jsonb_build_object('id',uid,'name',person->>'name','title',person->>'title',
    'role',a->>'role','note',coalesce(a->>'note',''),'shift',coalesce(a->>'shift',''),'start',coalesce(a->>'start',''),'end',coalesce(a->>'end','')));
  END LOOP;
  UPDATE private.adm_service_orders SET details=d-'technicians',technicians=assignments,version=version+1,updated_at=now()
   WHERE id=o.id RETURNING * INTO o;
  action_name:='save';
 ELSE
  target:=CASE p_action WHEN 'plan' THEN 'planned' WHEN 'start' THEN 'in_progress' WHEN 'complete' THEN 'completed' WHEN 'cancel' THEN 'cancelled' END;
  IF NOT ((p_action='plan' AND o.state='draft') OR (p_action='start' AND o.state='planned')
   OR (p_action='complete' AND o.state='in_progress') OR (p_action='cancel' AND o.state IN ('draft','planned'))) THEN
   RAISE EXCEPTION 'Invalid transition' USING ERRCODE='22023'; END IF;
  IF p_action IN ('plan','start','complete') AND
   (coalesce(o.details->>'planned_start','')='' OR coalesce(o.details->>'planned_end','')=''
    OR jsonb_array_length(o.technicians)=0) THEN RAISE EXCEPTION 'Schedule and technicians required' USING ERRCODE='22023'; END IF;
  IF p_action='complete' AND (coalesce(btrim(o.details->>'work'),'')='' OR
    coalesce(o.details->>'actual_start','')='' OR coalesce(o.details->>'actual_end','')='' OR
    EXISTS(SELECT 1 FROM jsonb_array_elements(o.technicians) a JOIN private.adm_test_employees t ON t.id::text=a->>'id')) THEN
   RAISE EXCEPTION 'Report incomplete or test technician assigned' USING ERRCODE='23514'; END IF;
  UPDATE private.adm_service_orders SET state=target,version=version+1,updated_at=now() WHERE id=o.id RETURNING * INTO o;
  action_name:=p_action;
 END IF;
 INSERT INTO private.adm_service_events(order_id,action,actor) VALUES(o.id,action_name,auth.uid());
 RETURN to_jsonb(o);
END $$;
REVOKE ALL ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
