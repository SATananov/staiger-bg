-- Apply once after Phase 08.1. Published commercial revisions for rental and sale.
BEGIN;
CREATE TABLE private.adm_offer_revisions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 listing_id uuid NOT NULL REFERENCES public.listings(id),
 base_version bigint NOT NULL CHECK(base_version>0),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 state text NOT NULL CHECK(state IN ('draft','published','discarded')),
 payload jsonb NOT NULL,
 created_by uuid NOT NULL, updated_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 finished_by uuid, finished_at timestamptz
);
CREATE UNIQUE INDEX adm_offer_one_draft ON private.adm_offer_revisions(listing_id) WHERE state='draft';
ALTER TABLE private.adm_offer_revisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_offer_revisions FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_offer_commercial_revision(p_listing uuid,p_action text,p_version integer,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE l public.listings%ROWTYPE; r private.adm_offer_revisions%ROWTYPE;
 live jsonb; v_mode text; v_amount text; v_currency text; v_unit text; v_vat text; v_status text;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
   RAISE EXCEPTION 'Verified owner or admin required' USING ERRCODE='42501';
 END IF;
 IF p_action IS NULL OR p_action NOT IN ('read','save','publish','discard') THEN
   RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
 END IF;
 IF p_action='publish' AND NOT private.has_role('owner') THEN
   RAISE EXCEPTION 'Owner required' USING ERRCODE='42501';
 END IF;
 SELECT * INTO l FROM public.listings WHERE id=p_listing FOR UPDATE;
 IF NOT FOUND OR l.deleted_at IS NOT NULL OR l.publication_status<>'published' OR l.review_status<>'approved' THEN
   RAISE EXCEPTION 'Published offer unavailable' USING ERRCODE='55000';
 END IF;
 live:=jsonb_build_object('mode',l.price_mode::text,'amount',l.amount::text,'currency',btrim(l.currency),
   'unit',l.price_unit,'vat',l.vat_included::text,'status',CASE WHEN l.kind='rental' THEN l.rental_status::text ELSE l.sale_status::text END);
 SELECT * INTO r FROM private.adm_offer_revisions WHERE listing_id=p_listing AND state='draft' FOR UPDATE;
 IF p_action='read' THEN
   RETURN jsonb_build_object('kind',l.kind::text,'code',l.listing_code,'machine_id',l.machine_id,
     'current_version',l.row_version,'base_version',coalesce(r.base_version,l.row_version),
     'version',coalesce(r.version,0),'live',live,'payload',coalesce(r.payload,live));
 END IF;
 IF p_version IS NULL OR p_version<>coalesce(r.version,0) THEN
   RAISE EXCEPTION 'Revision changed' USING ERRCODE='40001';
 END IF;
 IF p_action='discard' THEN
   IF r.id IS NULL THEN RAISE EXCEPTION 'No draft' USING ERRCODE='55000'; END IF;
   UPDATE private.adm_offer_revisions SET state='discarded',version=version+1,finished_by=auth.uid(),
     finished_at=now(),updated_by=auth.uid(),updated_at=now() WHERE id=r.id;
   RETURN jsonb_build_object('state','discarded');
 END IF;
 IF r.id IS NOT NULL AND r.base_version<>l.row_version THEN
   RAISE EXCEPTION 'Published offer changed' USING ERRCODE='40001';
 END IF;
 IF p_action='save' THEN
   IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR
      (p_payload->>'base_version') IS DISTINCT FROM l.row_version::text THEN
     RAISE EXCEPTION 'Published offer changed' USING ERRCODE='40001';
   END IF;
   v_mode:=nullif(p_payload->>'mode',''); v_amount:=nullif(p_payload->>'amount','');
   v_currency:=upper(nullif(p_payload->>'currency','')); v_unit:=nullif(btrim(p_payload->>'unit'),'');
   v_vat:=nullif(p_payload->>'vat',''); v_status:=p_payload->>'status';
   IF v_mode IS NOT NULL AND v_mode NOT IN ('fixed','from','on_request') OR
      v_amount IS NOT NULL AND v_amount !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' OR
      v_currency IS NOT NULL AND v_currency !~ '^[A-Z]{3}$' OR
      (v_amount IS NULL)<>(v_currency IS NULL) OR
      v_mode='on_request' AND v_amount IS NOT NULL OR
      v_mode IN ('fixed','from') AND v_amount IS NULL OR
      length(v_unit)>80 OR v_vat IS NOT NULL AND v_vat NOT IN ('true','false') OR
      v_status IS NULL OR (l.kind='rental' AND v_status NOT IN ('unknown','available','reserved','rented','unavailable')) OR
      (l.kind='sale' AND v_status NOT IN ('unknown','available','reserved','sold','withdrawn')) THEN
     RAISE EXCEPTION 'Invalid commercial values' USING ERRCODE='22023';
   END IF;
   p_payload:=jsonb_build_object('mode',v_mode,'amount',v_amount,'currency',v_currency,'unit',v_unit,'vat',v_vat,'status',v_status);
   IF r.id IS NULL THEN
     INSERT INTO private.adm_offer_revisions(listing_id,base_version,state,payload,created_by,updated_by)
       VALUES(p_listing,l.row_version,'draft',p_payload,auth.uid(),auth.uid()) RETURNING * INTO r;
   ELSE
     UPDATE private.adm_offer_revisions SET payload=p_payload,version=version+1,updated_by=auth.uid(),updated_at=now()
       WHERE id=r.id RETURNING * INTO r;
   END IF;
   RETURN jsonb_build_object('state','draft','version',r.version);
 END IF;
 IF r.id IS NULL THEN RAISE EXCEPTION 'No draft' USING ERRCODE='55000'; END IF;
 -- Draft transition and publication are atomic. Existing published-edit guards stay enabled.
 UPDATE public.listings SET publication_status='draft',row_version=row_version+1 WHERE id=p_listing;
 UPDATE public.listings SET price_mode=(r.payload->>'mode')::public.price_mode,
   amount=(r.payload->>'amount')::numeric,currency=r.payload->>'currency',price_unit=r.payload->>'unit',
   vat_included=(r.payload->>'vat')::boolean,
   rental_status=CASE WHEN l.kind='rental' THEN (r.payload->>'status')::public.rental_state ELSE NULL END,
   sale_status=CASE WHEN l.kind='sale' THEN (r.payload->>'status')::public.sale_state ELSE NULL END,
   review_status='approved',publication_status='published',row_version=row_version+1 WHERE id=p_listing;
 UPDATE private.adm_offer_revisions SET state='published',version=version+1,finished_by=auth.uid(),
   finished_at=now(),updated_by=auth.uid(),updated_at=now() WHERE id=r.id;
 RETURN jsonb_build_object('state','published');
END $$;
REVOKE ALL ON FUNCTION public.admin_offer_commercial_revision(uuid,text,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_offer_commercial_revision(uuid,text,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
