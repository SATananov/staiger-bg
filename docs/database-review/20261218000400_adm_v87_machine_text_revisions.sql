-- Reviewed machine and offering text revisions. Apply after the existing Phase 08.1 migrations.
BEGIN;
CREATE TABLE private.adm_v87_machine_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 machine_id uuid NOT NULL REFERENCES public.machines(id),
 base_version bigint NOT NULL CHECK(base_version>0),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 state text NOT NULL CHECK(state IN ('draft','published','discarded')),
 payload jsonb NOT NULL,
 created_by uuid NOT NULL, updated_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz, finished_by uuid
);
CREATE UNIQUE INDEX adm_v87_one_draft ON private.adm_v87_machine_revisions(machine_id) WHERE state='draft';
ALTER TABLE private.adm_v87_machine_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_v87_machine_revisions FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.adm_v87_machine_text_snapshot(p_machine uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(jsonb_agg(x.item ORDER BY x.kind,x.id),'[]'::jsonb) FROM (
   SELECT 'machine'::text kind,t.id,jsonb_build_object('kind','machine','id',t.id,'locale',t.locale::text,'title',t.title,'description',coalesce(t.description,'')) item
   FROM public.machine_translations t WHERE t.machine_id=p_machine AND t.publication_status='published' AND t.review_status='approved'
   UNION ALL
   SELECT 'listing',t.id,jsonb_build_object('kind','listing','id',t.id,'locale',t.locale::text,'title',t.title,'description',coalesce(t.description,''))
   FROM public.listing_translations t JOIN public.listings l ON l.id=t.listing_id
   WHERE l.machine_id=p_machine AND l.deleted_at IS NULL AND l.publication_status='published' AND l.review_status='approved'
     AND t.publication_status='published' AND t.review_status='approved'
 ) x
$$;
REVOKE ALL ON FUNCTION private.adm_v87_machine_text_snapshot(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_v87_machine_text_revision(p_machine uuid,p_action text,p_version integer,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE
 m public.machines%ROWTYPE; r private.adm_v87_machine_revisions%ROWTYPE;
 live jsonb; item jsonb; original jsonb; seen uuid[] := ARRAY[]::uuid[]; item_id uuid; changed integer;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
   RAISE EXCEPTION 'Verified owner or administrator required' USING ERRCODE='42501';
 END IF;
 IF p_action NOT IN ('read','save','publish','discard') OR p_action IS NULL THEN
   RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
 END IF;
 IF p_action='publish' AND NOT private.has_role('owner') THEN
   RAISE EXCEPTION 'Owner required for publication' USING ERRCODE='42501';
 END IF;
 -- Serialize revisions and check the aggregate version before any mutation.
 SELECT * INTO m FROM public.machines WHERE id=p_machine FOR UPDATE;
 IF NOT FOUND OR m.deleted_at IS NOT NULL OR m.publication_status<>'published' OR m.review_status<>'approved' THEN
   RAISE EXCEPTION 'Published machine unavailable' USING ERRCODE='55000';
 END IF;
 live:=private.adm_v87_machine_text_snapshot(p_machine);
 SELECT * INTO r FROM private.adm_v87_machine_revisions WHERE machine_id=p_machine AND state='draft' FOR UPDATE;
 IF p_action='read' THEN
   RETURN jsonb_build_object('base_version',coalesce(r.base_version,m.row_version),
     'current_version',m.row_version,'version',coalesce(r.version,0),'payload',coalesce(r.payload,live),
     'history',coalesce((SELECT jsonb_agg(h ORDER BY h->>'at' DESC) FROM (
       SELECT jsonb_build_object('state',state,'by',finished_by,'at',finished_at) h
       FROM private.adm_v87_machine_revisions WHERE machine_id=p_machine AND state<>'draft'
       ORDER BY finished_at DESC LIMIT 10) q),'[]'::jsonb));
 END IF;
 IF p_version IS NULL OR p_version<>coalesce(r.version,0) THEN
   RAISE EXCEPTION 'Revision changed; reload' USING ERRCODE='40001';
 END IF;
 IF p_action='discard' THEN
   IF r.id IS NULL THEN RAISE EXCEPTION 'No draft' USING ERRCODE='55000'; END IF;
   UPDATE private.adm_v87_machine_revisions SET state='discarded',finished_at=now(),finished_by=auth.uid(),
      updated_at=now(),updated_by=auth.uid(),version=version+1 WHERE id=r.id;
   RETURN jsonb_build_object('state','discarded');
 END IF;
 IF p_action='save' THEN
   IF (r.id IS NOT NULL AND r.base_version<>m.row_version)
      OR (r.id IS NULL AND (p_payload->>'base_version') IS DISTINCT FROM m.row_version::text) THEN
     RAISE EXCEPTION 'Published record changed; reload' USING ERRCODE='40001';
   END IF;
   IF jsonb_typeof(p_payload->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'items')<>jsonb_array_length(live)
      OR jsonb_array_length(live)=0 OR jsonb_array_length(live)>100 THEN
     RAISE EXCEPTION 'Invalid text entries' USING ERRCODE='22023';
   END IF;
   FOR item IN SELECT value FROM jsonb_array_elements(p_payload->'items') LOOP
     IF jsonb_typeof(item) IS DISTINCT FROM 'object' OR coalesce(item->>'id','') !~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
       OR jsonb_typeof(item->'title') IS DISTINCT FROM 'string' OR length(btrim(item->>'title')) NOT BETWEEN 1 AND 240
       OR jsonb_typeof(item->'description') IS DISTINCT FROM 'string' OR length(item->>'description')>5000 THEN
       RAISE EXCEPTION 'Invalid title or description' USING ERRCODE='22023';
     END IF;
     item_id:=(item->>'id')::uuid;
     IF item_id=ANY(seen) THEN RAISE EXCEPTION 'Duplicate text entry' USING ERRCODE='22023'; END IF;
     seen:=array_append(seen,item_id);
     SELECT value INTO original FROM jsonb_array_elements(live)
       WHERE value->>'id'=item->>'id' AND value->>'kind'=item->>'kind' AND value->>'locale'=item->>'locale';
     IF NOT FOUND THEN RAISE EXCEPTION 'Unknown text entry' USING ERRCODE='22023'; END IF;
   END LOOP;
   IF r.id IS NULL THEN
     INSERT INTO private.adm_v87_machine_revisions(machine_id,base_version,state,payload,created_by,updated_by)
       VALUES(p_machine,m.row_version,'draft',p_payload->'items',auth.uid(),auth.uid()) RETURNING * INTO r;
   ELSE
     UPDATE private.adm_v87_machine_revisions SET payload=p_payload->'items',version=version+1,
       updated_at=now(),updated_by=auth.uid() WHERE id=r.id RETURNING * INTO r;
   END IF;
   RETURN jsonb_build_object('state','draft','version',r.version);
 END IF;
 IF r.id IS NULL OR r.base_version<>m.row_version THEN
   RAISE EXCEPTION 'No current draft; reload' USING ERRCODE='40001';
 END IF;
 -- The two updates occur in one transaction. Other sessions see the old
 -- published text until commit. Existing guards remain enabled.
 FOR item IN SELECT value FROM jsonb_array_elements(r.payload) LOOP
   item_id:=(item->>'id')::uuid;
   SELECT value INTO original FROM jsonb_array_elements(live)
    WHERE value->>'id'=item->>'id' AND value->>'kind'=item->>'kind' AND value->>'locale'=item->>'locale';
   IF NOT FOUND THEN RAISE EXCEPTION 'Text entry changed' USING ERRCODE='40001'; END IF;
   IF original->>'title'=item->>'title' AND original->>'description'=item->>'description' THEN CONTINUE; END IF;
   IF item->>'kind'='machine' THEN
     UPDATE public.machine_translations SET publication_status='draft',row_version=row_version+1 WHERE id=item_id AND machine_id=p_machine AND publication_status='published';
     GET DIAGNOSTICS changed=ROW_COUNT;
     IF changed<>1 THEN RAISE EXCEPTION 'Text entry changed' USING ERRCODE='40001'; END IF;
     UPDATE public.machine_translations SET title=item->>'title',description=nullif(item->>'description',''),
       review_status='approved',publication_status='published',row_version=row_version+1 WHERE id=item_id;
   ELSE
     UPDATE public.listing_translations t SET publication_status='draft',row_version=t.row_version+1
       FROM public.listings l WHERE t.id=item_id AND t.listing_id=l.id AND l.machine_id=p_machine
        AND l.deleted_at IS NULL AND t.publication_status='published';
     GET DIAGNOSTICS changed=ROW_COUNT;
     IF changed<>1 THEN RAISE EXCEPTION 'Text entry changed' USING ERRCODE='40001'; END IF;
     UPDATE public.listing_translations SET title=item->>'title',description=nullif(item->>'description',''),
       review_status='approved',publication_status='published',row_version=row_version+1 WHERE id=item_id;
   END IF;
 END LOOP;
 UPDATE private.adm_v87_machine_revisions SET state='published',finished_at=now(),finished_by=auth.uid(),
   updated_at=now(),updated_by=auth.uid(),version=version+1 WHERE id=r.id;
 RETURN jsonb_build_object('state','published');
END $$;
REVOKE ALL ON FUNCTION public.admin_v87_machine_text_revision(uuid,text,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_v87_machine_text_revision(uuid,text,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
