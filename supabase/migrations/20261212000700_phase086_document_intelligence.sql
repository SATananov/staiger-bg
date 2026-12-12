-- Phase 08.6: private, auditable extraction and human-reviewed specification candidates.
BEGIN;
CREATE TABLE public.document_extraction_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),document_family_id uuid NOT NULL REFERENCES public.technical_document_families(id) ON DELETE RESTRICT,
 document_version_id uuid NOT NULL REFERENCES public.technical_document_versions(id) ON DELETE RESTRICT,source_asset_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),engine text NOT NULL CHECK(engine='pdfjs-native'),engine_version text NOT NULL CHECK(length(engine_version) BETWEEN 1 AND 40),
 configuration jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(configuration)='object'),status text NOT NULL DEFAULT 'queued' CHECK(status IN('queued','processing','completed','failed','cancelled')),
 result_class text CHECK(result_class IN('native_text','no_native_text')),initiated_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),started_at timestamptz,completed_at timestamptz,cancellation_requested_at timestamptz,
 error_code text CHECK(error_code IS NULL OR error_code IN('source_changed','unsupported_pdf','page_limit','text_limit','processing_timeout','cancelled','stale_operation','processing_failed')),
 row_version bigint NOT NULL DEFAULT 1 CHECK(row_version>0)
);
CREATE UNIQUE INDEX document_extraction_one_active_version ON public.document_extraction_runs(document_version_id) WHERE status IN('queued','processing');
CREATE INDEX document_extraction_family_created_idx ON public.document_extraction_runs(document_family_id,created_at DESC);
CREATE TABLE public.document_extracted_pages (
 run_id uuid NOT NULL REFERENCES public.document_extraction_runs(id) ON DELETE RESTRICT,page_number integer NOT NULL CHECK(page_number BETWEEN 1 AND 200),
 page_text text NOT NULL CHECK(length(page_text)<=100000),lines jsonb NOT NULL CHECK(jsonb_typeof(lines)='array' AND jsonb_array_length(lines)<=3000),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(run_id,page_number)
);
CREATE TABLE public.document_extraction_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,run_id uuid NOT NULL REFERENCES public.document_extraction_runs(id) ON DELETE RESTRICT,
 document_family_id uuid NOT NULL REFERENCES public.technical_document_families(id) ON DELETE RESTRICT,actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 event_type text NOT NULL CHECK(event_type IN('queued','processing','completed','failed','cancel_requested','cancelled','stale_reconciled')),
 occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(details)='object')
);
CREATE INDEX document_extraction_events_run_idx ON public.document_extraction_events(run_id,occurred_at,id);
CREATE TABLE public.technical_specification_candidates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),run_id uuid NOT NULL REFERENCES public.document_extraction_runs(id) ON DELETE RESTRICT,
 document_family_id uuid NOT NULL REFERENCES public.technical_document_families(id) ON DELETE RESTRICT,document_version_id uuid NOT NULL REFERENCES public.technical_document_versions(id) ON DELETE RESTRICT,
 source_asset_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
 source_page integer NOT NULL CHECK(source_page BETWEEN 1 AND 200),source_location jsonb NOT NULL CHECK(jsonb_typeof(source_location)='object'),source_excerpt text NOT NULL CHECK(length(source_excerpt) BETWEEN 1 AND 4000),
 original_field_label text NOT NULL CHECK(length(btrim(original_field_label)) BETWEEN 1 AND 160),original_value text NOT NULL CHECK(length(original_value)<=500),
 original_unit text CHECK(original_unit IS NULL OR length(original_unit)<=80),definition_id uuid NOT NULL REFERENCES public.specification_definitions(id) ON DELETE RESTRICT,
 proposed_value jsonb NOT NULL CHECK(jsonb_typeof(proposed_value)='object'),proposed_unit text CHECK(proposed_unit IS NULL OR length(proposed_unit)<=80),
 extraction_method text NOT NULL CHECK(extraction_method='human_selected_native_pdf_text'),confidence numeric CHECK(confidence IS NULL OR confidence BETWEEN 0 AND 1),
 confidence_meaning text NOT NULL CHECK(length(confidence_meaning) BETWEEN 1 AND 240),target_machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
 target_machine_row_version bigint NOT NULL CHECK(target_machine_row_version>0),applicability_note text NOT NULL CHECK(length(btrim(applicability_note)) BETWEEN 12 AND 1000),
 applicability_confirmed_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,applicability_confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'pending_review' CHECK(status IN('pending_review','confirmed','corrected','rejected','applied')),conflict_reviewed boolean NOT NULL DEFAULT false,
 rejection_reason text CHECK(rejection_reason IS NULL OR length(rejection_reason)<=1000),decided_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,decided_at timestamptz,applied_at timestamptz,
 row_version bigint NOT NULL DEFAULT 1 CHECK(row_version>0),created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX technical_spec_candidate_run_idx ON public.technical_specification_candidates(run_id,created_at,id);
CREATE INDEX technical_spec_candidate_machine_idx ON public.technical_specification_candidates(target_machine_id,status);
CREATE TABLE public.technical_specification_candidate_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,candidate_id uuid NOT NULL REFERENCES public.technical_specification_candidates(id) ON DELETE RESTRICT,
 document_family_id uuid NOT NULL REFERENCES public.technical_document_families(id) ON DELETE RESTRICT,actor_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 event_type text NOT NULL CHECK(event_type IN('created','confirmed','corrected','rejected','applied')),occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 before_state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(before_state)='object'),after_state jsonb NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(after_state)='object')
);
CREATE INDEX technical_spec_candidate_events_idx ON public.technical_specification_candidate_events(candidate_id,occurred_at,id);
CREATE OR REPLACE FUNCTION private.phase086_can_access_family(p_family uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) AND private.phase084_can_read_family(p_family)
$$;
CREATE OR REPLACE FUNCTION private.phase086_can_manage_family(p_family uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
 SELECT auth.uid() IS NOT NULL AND COALESCE(auth.jwt()->>'aal','aal1')='aal2' AND (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) AND private.phase085_can_manage_family(p_family)
$$;
REVOKE ALL ON FUNCTION private.phase086_can_access_family(uuid),private.phase086_can_manage_family(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.phase086_can_access_family(uuid),private.phase086_can_manage_family(uuid) TO authenticated;
ALTER TABLE public.document_extraction_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_extracted_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_extraction_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technical_specification_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technical_specification_candidate_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY phase086_run_read ON public.document_extraction_runs FOR SELECT TO authenticated USING(private.phase086_can_access_family(document_family_id));
CREATE POLICY phase086_pages_read ON public.document_extracted_pages FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.document_extraction_runs r WHERE r.id=run_id AND private.phase086_can_access_family(r.document_family_id)));
CREATE POLICY phase086_run_events_read ON public.document_extraction_events FOR SELECT TO authenticated USING(private.phase086_can_access_family(document_family_id));
CREATE POLICY phase086_candidate_read ON public.technical_specification_candidates FOR SELECT TO authenticated USING(private.phase086_can_access_family(document_family_id));
CREATE POLICY phase086_candidate_events_read ON public.technical_specification_candidate_events FOR SELECT TO authenticated USING(private.phase086_can_access_family(document_family_id));
REVOKE ALL ON public.document_extraction_runs,public.document_extracted_pages,public.document_extraction_events,public.technical_specification_candidates,public.technical_specification_candidate_events FROM PUBLIC,anon;
GRANT SELECT ON public.document_extraction_runs,public.document_extracted_pages,public.document_extraction_events,public.technical_specification_candidates,public.technical_specification_candidate_events TO authenticated;

CREATE OR REPLACE FUNCTION public.phase086_start_extraction(p_version uuid,p_engine text,p_engine_version text,p_config jsonb DEFAULT '{}'::jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE f uuid;a uuid;h text;rid uuid;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';END IF;
 SELECT v.family_id,v.media_asset_id,x.sha256::text INTO f,a,h FROM public.technical_document_versions v JOIN public.media_assets x ON x.id=v.media_asset_id WHERE v.id=p_version AND private.phase086_can_manage_family(v.family_id) AND private.phase085_document_version_available(v.id);
 IF NOT FOUND THEN RAISE EXCEPTION 'available immutable version is not authorized' USING ERRCODE='42501';END IF;
 IF p_engine<>'pdfjs-native' OR p_engine_version !~ '^[0-9]+\.[0-9]+\.[0-9]+$' OR jsonb_typeof(p_config) IS DISTINCT FROM 'object' OR length(p_config::text)>2000 THEN RAISE EXCEPTION 'unsupported extraction engine or configuration' USING ERRCODE='22023';END IF;
 INSERT INTO public.document_extraction_runs(document_family_id,document_version_id,source_asset_id,source_sha256,engine,engine_version,configuration,initiated_by)
 VALUES(f,p_version,a,lower(replace(h,'\x','')),p_engine,p_engine_version,p_config,auth.uid()) RETURNING id INTO rid;
 INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type,details) VALUES(rid,f,auth.uid(),'queued',jsonb_build_object('engine',p_engine,'engine_version',p_engine_version));RETURN rid;
END $$;
CREATE OR REPLACE FUNCTION public.phase086_claim_extraction(p_run uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE f uuid;
BEGIN
 SELECT document_family_id INTO f FROM public.document_extraction_runs WHERE id=p_run FOR UPDATE;
 IF NOT FOUND OR NOT private.phase086_can_manage_family(f) THEN RAISE EXCEPTION 'extraction unavailable' USING ERRCODE='42501';END IF;
 UPDATE public.document_extraction_runs SET status='processing',started_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run AND status='queued';
 IF NOT FOUND THEN RETURN false;END IF;
 INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type) VALUES(p_run,f,auth.uid(),'processing');RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.phase086_cancel_extraction(p_run uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE r public.document_extraction_runs%ROWTYPE;
BEGIN
 SELECT * INTO r FROM public.document_extraction_runs WHERE id=p_run FOR UPDATE;
 IF NOT FOUND OR NOT private.phase086_can_manage_family(r.document_family_id) THEN RAISE EXCEPTION 'extraction unavailable' USING ERRCODE='42501';END IF;
 IF private.has_role('editor') AND NOT(private.has_role('owner') OR private.has_role('admin')) AND r.initiated_by<>auth.uid() THEN RAISE EXCEPTION 'Editor may cancel only own operation' USING ERRCODE='42501';END IF;
 IF r.status='queued' THEN UPDATE public.document_extraction_runs SET status='cancelled',error_code='cancelled',completed_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run;
 ELSIF r.status='processing' AND r.cancellation_requested_at IS NULL THEN UPDATE public.document_extraction_runs SET cancellation_requested_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run;
 ELSE RETURN r.status;END IF;
 INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type) VALUES(p_run,r.document_family_id,auth.uid(),CASE WHEN r.status='queued' THEN 'cancelled' ELSE 'cancel_requested' END);
 RETURN CASE WHEN r.status='queued' THEN 'cancelled' ELSE 'cancel_requested' END;
END $$;
CREATE OR REPLACE FUNCTION public.phase086_extraction_cancel_requested(p_run uuid) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE f uuid;c timestamptz;s text;
BEGIN
 SELECT document_family_id,cancellation_requested_at,status INTO f,c,s FROM public.document_extraction_runs WHERE id=p_run;
 IF NOT FOUND OR NOT private.phase086_can_manage_family(f) THEN RAISE EXCEPTION 'extraction unavailable' USING ERRCODE='42501';END IF;RETURN c IS NOT NULL OR s='cancelled';
END $$;
CREATE OR REPLACE FUNCTION public.phase086_complete_extraction(p_run uuid,p_pages jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE r public.document_extraction_runs%ROWTYPE;page_item jsonb;n integer;chars bigint;result_kind text;
BEGIN
 SELECT * INTO r FROM public.document_extraction_runs WHERE id=p_run FOR UPDATE;
 IF NOT FOUND OR NOT private.phase086_can_manage_family(r.document_family_id) THEN RAISE EXCEPTION 'extraction unavailable' USING ERRCODE='42501';END IF;
 IF r.status<>'processing' THEN RAISE EXCEPTION 'operation is no longer processing' USING ERRCODE='55000';END IF;
 IF r.cancellation_requested_at IS NOT NULL THEN UPDATE public.document_extraction_runs SET status='cancelled',error_code='cancelled',completed_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run;INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type) VALUES(p_run,r.document_family_id,auth.uid(),'cancelled');RETURN jsonb_build_object('status','cancelled');END IF;
 IF jsonb_typeof(p_pages) IS DISTINCT FROM 'array' OR jsonb_array_length(p_pages)>200 THEN RAISE EXCEPTION 'invalid extraction page count' USING ERRCODE='22023';END IF;
 SELECT count(*),COALESCE(sum(length(p->>'text')),0) INTO n,chars FROM jsonb_array_elements(p_pages) p;
 IF chars>2000000 THEN RAISE EXCEPTION 'extracted text exceeds limit' USING ERRCODE='54000';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) p WHERE jsonb_typeof(p) IS DISTINCT FROM 'object' OR (p->>'page') !~ '^[0-9]+$' OR (p->>'page')::integer NOT BETWEEN 1 AND 200 OR jsonb_typeof(p->'lines') IS DISTINCT FROM 'array' OR length(p->>'text')>100000 OR jsonb_array_length(p->'lines')>3000) THEN RAISE EXCEPTION 'invalid extracted page' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT p->>'page' FROM jsonb_array_elements(p_pages) p GROUP BY p->>'page' HAVING count(*)>1) THEN RAISE EXCEPTION 'duplicate extracted page' USING ERRCODE='22023';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.id=r.document_version_id AND a.id=r.source_asset_id AND lower(replace(a.sha256::text,'\x',''))=r.source_sha256 AND private.phase085_document_version_available(v.id)) THEN RAISE EXCEPTION 'immutable source identity changed' USING ERRCODE='55000';END IF;
 result_kind:=CASE WHEN NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) x WHERE length(btrim(x->>'text'))>0) THEN 'no_native_text' ELSE 'native_text' END;
 FOR page_item IN SELECT value FROM jsonb_array_elements(p_pages) LOOP INSERT INTO public.document_extracted_pages(run_id,page_number,page_text,lines) VALUES(p_run,(page_item->>'page')::integer,page_item->>'text',page_item->'lines');END LOOP;
 UPDATE public.document_extraction_runs SET status='completed',result_class=result_kind,completed_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run;
 INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type,details) VALUES(p_run,r.document_family_id,auth.uid(),'completed',jsonb_build_object('page_count',n,'text_characters',chars,'result_class',result_kind));
 RETURN jsonb_build_object('status','completed','result_class',result_kind,'page_count',n,'text_characters',chars);
END $$;
CREATE OR REPLACE FUNCTION public.phase086_fail_extraction(p_run uuid,p_error text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE r public.document_extraction_runs%ROWTYPE;new_status text;
BEGIN
 SELECT * INTO r FROM public.document_extraction_runs WHERE id=p_run FOR UPDATE;
 IF NOT FOUND OR NOT private.phase086_can_manage_family(r.document_family_id) THEN RAISE EXCEPTION 'extraction unavailable' USING ERRCODE='42501';END IF;
 IF r.status NOT IN('queued','processing') THEN RETURN r.status;END IF;
 IF p_error NOT IN('source_changed','unsupported_pdf','page_limit','text_limit','processing_timeout','cancelled','processing_failed') THEN RAISE EXCEPTION 'invalid extraction error code' USING ERRCODE='22023';END IF;
 new_status:=CASE WHEN p_error='cancelled' OR r.cancellation_requested_at IS NOT NULL THEN 'cancelled' ELSE 'failed' END;
 UPDATE public.document_extraction_runs SET status=new_status,error_code=CASE WHEN new_status='cancelled' THEN 'cancelled' ELSE p_error END,completed_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run;
 INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type,details) VALUES(p_run,r.document_family_id,auth.uid(),CASE WHEN new_status='cancelled' THEN 'cancelled' ELSE 'failed' END,jsonb_build_object('error_code',CASE WHEN new_status='cancelled' THEN 'cancelled' ELSE p_error END));RETURN new_status;
END $$;
CREATE OR REPLACE FUNCTION public.phase086_reconcile_stale_extractions(p_older_than interval DEFAULT interval '20 minutes') RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE n integer;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator with MFA required' USING ERRCODE='42501';END IF;
 IF p_older_than<interval '2 minutes' OR p_older_than>interval '1 day' THEN RAISE EXCEPTION 'invalid stale interval' USING ERRCODE='22023';END IF;
 WITH stale AS (UPDATE public.document_extraction_runs SET status='failed',error_code='stale_operation',completed_at=clock_timestamp(),row_version=row_version+1 WHERE status IN('queued','processing') AND COALESCE(started_at,created_at)<clock_timestamp()-p_older_than AND private.phase085_can_manage_family(document_family_id) RETURNING id,document_family_id)
 INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type,details) SELECT id,document_family_id,auth.uid(),'stale_reconciled',jsonb_build_object('error_code','stale_operation') FROM stale;
 GET DIAGNOSTICS n=ROW_COUNT;RETURN n;
END $$;
CREATE OR REPLACE FUNCTION private.phase086_compare_candidate(p_candidate uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE c public.technical_specification_candidates%ROWTYPE;d public.specification_definitions%ROWTYPE;s public.machine_specifications%ROWTYPE;v jsonb;equal_value boolean:=false;unit_state text:='not_applicable';converted numeric;
BEGIN
 SELECT * INTO c FROM public.technical_specification_candidates WHERE id=p_candidate;
 IF NOT FOUND OR NOT private.phase086_can_access_family(c.document_family_id) THEN RAISE EXCEPTION 'candidate unavailable' USING ERRCODE='42501';END IF;
 SELECT * INTO d FROM public.specification_definitions WHERE id=c.definition_id AND category_id=(SELECT category_id FROM public.machines WHERE id=c.target_machine_id);
 IF NOT FOUND THEN RETURN jsonb_build_object('state','incompatible_definition');END IF;
 SELECT * INTO s FROM public.machine_specifications WHERE machine_id=c.target_machine_id AND definition_id=c.definition_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('state','missing');END IF;
 v:=CASE d.value_kind WHEN 'text' THEN jsonb_build_object('text_value',s.text_value) WHEN 'integer' THEN jsonb_build_object('integer_value',s.integer_value) WHEN 'decimal' THEN jsonb_build_object('decimal_value',s.decimal_value,'unit',s.value_unit) WHEN 'boolean' THEN jsonb_build_object('boolean_value',s.boolean_value) WHEN 'enum' THEN jsonb_build_object('enum_value',s.enum_value) WHEN 'dimensions' THEN jsonb_build_object('dimensions_value',s.dimensions_value,'unit',s.value_unit) ELSE '{}'::jsonb END;
 CASE d.value_kind
  WHEN 'text' THEN equal_value:=c.proposed_value->>'text_value' IS NOT DISTINCT FROM s.text_value;
  WHEN 'integer' THEN
   IF c.proposed_value->>'value_unit' IS NOT DISTINCT FROM s.value_unit THEN equal_value:=NULLIF(c.proposed_value->>'integer_value','')::bigint IS NOT DISTINCT FROM s.integer_value;
   ELSE converted:=private.phase082_convert_unit_value(NULLIF(c.proposed_value->>'integer_value','')::numeric,c.proposed_value->>'value_unit',s.value_unit);unit_state:=CASE WHEN converted IS NULL THEN 'ambiguous_unit' ELSE 'converted' END;equal_value:=converted IS NOT NULL AND converted IS NOT DISTINCT FROM s.integer_value::numeric;END IF;
  WHEN 'decimal' THEN
   IF c.proposed_value->>'value_unit' IS NOT DISTINCT FROM s.value_unit THEN equal_value:=NULLIF(c.proposed_value->>'decimal_value','')::numeric IS NOT DISTINCT FROM s.decimal_value;
   ELSE converted:=private.phase082_convert_unit_value(NULLIF(c.proposed_value->>'decimal_value','')::numeric,c.proposed_value->>'value_unit',s.value_unit);unit_state:=CASE WHEN converted IS NULL THEN 'ambiguous_unit' ELSE 'converted' END;equal_value:=converted IS NOT NULL AND converted IS NOT DISTINCT FROM s.decimal_value;END IF;
  WHEN 'boolean' THEN equal_value:=NULLIF(c.proposed_value->>'boolean_value','')::boolean IS NOT DISTINCT FROM s.boolean_value;
  WHEN 'enum' THEN equal_value:=c.proposed_value->>'enum_value' IS NOT DISTINCT FROM s.enum_value;
  WHEN 'dimensions' THEN equal_value:=c.proposed_value->'dimensions_value' IS NOT DISTINCT FROM s.dimensions_value AND c.proposed_value->>'value_unit' IS NOT DISTINCT FROM s.value_unit;unit_state:=CASE WHEN equal_value THEN 'exact' ELSE 'compound_dimension_requires_explicit_review' END;
 END CASE;
 RETURN jsonb_build_object('state',CASE WHEN equal_value THEN 'match' WHEN unit_state='ambiguous_unit' THEN 'ambiguous_unit' ELSE 'conflict' END,'existing',v,'unit_state',unit_state);
END $$;
REVOKE ALL ON FUNCTION private.phase086_compare_candidate(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION private.phase086_compare_candidate(uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.phase086_create_specification_candidate(p_run uuid,p_page integer,p_line text,p_excerpt text,p_label text,p_original_value text,p_original_unit text,p_definition uuid,p_proposed jsonb,p_proposed_unit text,p_machine uuid,p_applicability_note text,p_applicability_confirmed boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE r public.document_extraction_runs%ROWTYPE;f public.technical_document_families%ROWTYPE;m public.machines%ROWTYPE;d public.specification_definitions%ROWTYPE;locator jsonb;line_ev jsonb;cid uuid;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM public.document_extraction_runs WHERE id=p_run AND status='completed' AND result_class='native_text' FOR SHARE;
 IF NOT FOUND OR NOT private.phase086_can_manage_family(r.document_family_id) THEN RAISE EXCEPTION 'completed extraction unavailable' USING ERRCODE='42501';END IF;
 SELECT * INTO f FROM public.technical_document_families WHERE id=r.document_family_id;
 IF f.access_classification='owner_only' AND NOT private.has_role('owner') THEN RAISE EXCEPTION 'Owner-only source' USING ERRCODE='42501';END IF;
 SELECT lines INTO locator FROM public.document_extracted_pages WHERE run_id=p_run AND page_number=p_page;
 SELECT value INTO line_ev FROM jsonb_array_elements(locator) WHERE value->>'id'=p_line;
 IF NOT FOUND OR line_ev->>'text' IS DISTINCT FROM p_excerpt OR length(p_excerpt)>4000 OR length(COALESCE(p_original_value,''))=0 OR position(p_original_value in p_excerpt)=0 OR position(p_label in p_excerpt)=0 THEN RAISE EXCEPTION 'source locator, label and original value must match extracted evidence' USING ERRCODE='22023';END IF;
 SELECT * INTO m FROM public.machines WHERE id=p_machine AND deleted_at IS NULL AND publication_status='draft' FOR SHARE;
 IF NOT FOUND OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'editable draft machine unavailable' USING ERRCODE='42501';END IF;
 SELECT * INTO d FROM public.specification_definitions WHERE id=p_definition AND category_id=m.category_id AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'specification definition incompatible with machine category' USING ERRCODE='23503';END IF;
 IF f.manufacturer_id IS NOT NULL AND f.manufacturer_id IS DISTINCT FROM m.manufacturer_id THEN RAISE EXCEPTION 'document manufacturer conflicts with target machine' USING ERRCODE='23514';END IF;
 IF f.applicable_model IS NOT NULL AND lower(f.applicable_model)<>lower(COALESCE(m.model,'')) THEN RAISE EXCEPTION 'document model applicability conflicts with target machine' USING ERRCODE='23514';END IF;
 IF p_applicability_confirmed IS DISTINCT FROM true OR length(btrim(p_applicability_note)) NOT BETWEEN 12 AND 1000 OR jsonb_typeof(p_proposed) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'explicit applicability and typed proposal are required' USING ERRCODE='22023';END IF;
 INSERT INTO public.technical_specification_candidates(run_id,document_family_id,document_version_id,source_asset_id,source_sha256,source_page,source_location,source_excerpt,original_field_label,original_value,original_unit,definition_id,proposed_value,proposed_unit,extraction_method,confidence,confidence_meaning,target_machine_id,target_machine_row_version,applicability_note,applicability_confirmed_by,created_by)
 VALUES(p_run,r.document_family_id,r.document_version_id,r.source_asset_id,r.source_sha256,p_page,jsonb_build_object('line_id',p_line,'bbox',line_ev->'bbox'),p_excerpt,p_label,p_original_value,p_original_unit,p_definition,p_proposed || CASE WHEN p_proposed_unit IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('value_unit',p_proposed_unit) END,p_proposed_unit,'human_selected_native_pdf_text',NULL,'No automated model score is produced; a human selected this source line and proposed the value.',p_machine,m.row_version,p_applicability_note,auth.uid(),auth.uid()) RETURNING id INTO cid;
 INSERT INTO public.technical_specification_candidate_events(candidate_id,document_family_id,actor_id,event_type,after_state) VALUES(cid,r.document_family_id,auth.uid(),'created',jsonb_build_object('status','pending_review','definition_id',p_definition,'machine_id',p_machine,'source_page',p_page));RETURN cid;
END $$;
CREATE OR REPLACE FUNCTION public.phase086_compare_specification_candidate(p_candidate uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$ SELECT private.phase086_compare_candidate(p_candidate) $$;
CREATE OR REPLACE FUNCTION public.phase086_review_specification_candidate(p_candidate uuid,p_expected_version bigint,p_decision text,p_corrected jsonb DEFAULT NULL,p_reason text DEFAULT NULL,p_conflict_reviewed boolean DEFAULT false) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE c public.technical_specification_candidates%ROWTYPE;comp jsonb;newval jsonb;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator review required' USING ERRCODE='42501';END IF;
 SELECT * INTO c FROM public.technical_specification_candidates WHERE id=p_candidate FOR UPDATE;
 IF NOT FOUND OR NOT private.phase086_can_manage_family(c.document_family_id) THEN RAISE EXCEPTION 'candidate unavailable' USING ERRCODE='42501';END IF;
 IF c.row_version<>p_expected_version OR c.status NOT IN('pending_review','confirmed','corrected') THEN RAISE EXCEPTION 'stale or closed candidate' USING ERRCODE='40001';END IF;
 IF p_decision NOT IN('confirm','correct','reject') THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023';END IF;
 IF p_decision='reject' AND p_reason IS NOT NULL AND length(p_reason)>1000 THEN RAISE EXCEPTION 'reason too long' USING ERRCODE='22023';END IF;
 IF p_decision='correct' AND (jsonb_typeof(p_corrected) IS DISTINCT FROM 'object' OR length(COALESCE(p_reason,''))<8) THEN RAISE EXCEPTION 'explicit corrected value and reason required' USING ERRCODE='22023';END IF;
 comp:=private.phase086_compare_candidate(p_candidate);
 IF comp->>'state' IN('conflict','ambiguous_unit') AND p_conflict_reviewed IS DISTINCT FROM true AND p_decision IN('confirm','correct') THEN RAISE EXCEPTION 'conflict requires explicit review' USING ERRCODE='23514';END IF;
 newval:=CASE WHEN p_decision='correct' THEN p_corrected ELSE c.proposed_value END;
 UPDATE public.technical_specification_candidates SET proposed_value=newval,status=CASE p_decision WHEN 'confirm' THEN 'confirmed' WHEN 'correct' THEN 'corrected' ELSE 'rejected' END,conflict_reviewed=COALESCE(p_conflict_reviewed,false),rejection_reason=CASE WHEN p_decision='reject' THEN p_reason ELSE NULL END,proposed_unit=CASE WHEN p_decision='correct' THEN NULLIF(p_corrected->>'value_unit','') ELSE proposed_unit END,decided_by=auth.uid(),decided_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_candidate RETURNING row_version INTO p_expected_version;
 INSERT INTO public.technical_specification_candidate_events(candidate_id,document_family_id,actor_id,event_type,before_state,after_state) VALUES(p_candidate,c.document_family_id,auth.uid(),CASE p_decision WHEN 'confirm' THEN 'confirmed' WHEN 'correct' THEN 'corrected' ELSE 'rejected' END,jsonb_build_object('status',c.status,'proposed_value',c.proposed_value),jsonb_build_object('status',CASE p_decision WHEN 'confirm' THEN 'confirmed' WHEN 'correct' THEN 'corrected' ELSE 'rejected' END,'proposed_value',newval,'reason',p_reason,'conflict_reviewed',p_conflict_reviewed));RETURN p_expected_version;
END $$;
CREATE OR REPLACE FUNCTION public.phase086_apply_specification_candidate(p_candidate uuid,p_candidate_version bigint,p_machine_version bigint,p_allow_confidential_transfer boolean DEFAULT false) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE c public.technical_specification_candidates%ROWTYPE;m public.machines%ROWTYPE;f public.technical_document_families%ROWTYPE;d public.specification_definitions%ROWTYPE;v jsonb;payload jsonb;newver bigint;kind text;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';END IF;
 SELECT * INTO c FROM public.technical_specification_candidates WHERE id=p_candidate FOR UPDATE;
 IF NOT FOUND OR c.row_version<>p_candidate_version OR c.status NOT IN('confirmed','corrected') OR NOT private.phase086_can_manage_family(c.document_family_id) THEN RAISE EXCEPTION 'reviewed candidate unavailable' USING ERRCODE='42501';END IF;
 SELECT * INTO f FROM public.technical_document_families WHERE id=c.document_family_id;
 IF f.access_classification='owner_only' AND (NOT private.has_role('owner') OR p_allow_confidential_transfer IS DISTINCT FROM true) THEN RAISE EXCEPTION 'Owner must explicitly authorize confidential data transfer' USING ERRCODE='42501';END IF;
 SELECT * INTO m FROM public.machines WHERE id=c.target_machine_id FOR UPDATE;
 IF NOT FOUND OR m.deleted_at IS NOT NULL OR m.publication_status<>'draft' OR m.row_version<>p_machine_version OR m.category_id<>(SELECT category_id FROM public.specification_definitions WHERE id=c.definition_id) THEN RAISE EXCEPTION 'draft machine changed or is not applicable' USING ERRCODE='40001';END IF;
 IF m.row_version<>c.target_machine_row_version AND NOT c.conflict_reviewed THEN RAISE EXCEPTION 'machine changed since candidate creation; review the conflict first' USING ERRCODE='40001';END IF;
 IF f.manufacturer_id IS NOT NULL AND f.manufacturer_id IS DISTINCT FROM m.manufacturer_id OR f.applicable_model IS NOT NULL AND lower(f.applicable_model)<>lower(COALESCE(m.model,'')) THEN RAISE EXCEPTION 'machine applicability changed since review' USING ERRCODE='23514';END IF;
 IF NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'draft machine unavailable' USING ERRCODE='42501';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.document_extraction_runs r JOIN public.technical_document_versions t ON t.id=r.document_version_id WHERE r.id=c.run_id AND r.status='completed' AND r.source_sha256=c.source_sha256 AND t.id=c.document_version_id AND private.phase085_document_version_available(t.id)) THEN RAISE EXCEPTION 'source version unavailable' USING ERRCODE='55000';END IF;
 SELECT value_kind INTO kind FROM public.specification_definitions WHERE id=c.definition_id;
 payload:=jsonb_build_array(c.proposed_value || jsonb_build_object('definition_id',c.definition_id,'raw_value',c.original_value));
 SELECT row_version INTO newver FROM public.phase082_save_machine_specifications(m.id,p_machine_version,payload);
 UPDATE public.technical_specification_candidates SET status='applied',applied_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_candidate;
 INSERT INTO public.technical_specification_candidate_events(candidate_id,document_family_id,actor_id,event_type,before_state,after_state) VALUES(p_candidate,c.document_family_id,auth.uid(),'applied',jsonb_build_object('status',c.status),jsonb_build_object('status','applied','machine_id',m.id,'new_machine_version',newver));RETURN newver;
END $$;
REVOKE ALL ON FUNCTION public.phase086_start_extraction(uuid,text,text,jsonb),public.phase086_claim_extraction(uuid),public.phase086_cancel_extraction(uuid),public.phase086_extraction_cancel_requested(uuid),public.phase086_complete_extraction(uuid,jsonb),public.phase086_fail_extraction(uuid,text),public.phase086_reconcile_stale_extractions(interval),public.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean),public.phase086_compare_specification_candidate(uuid),public.phase086_review_specification_candidate(uuid,bigint,text,jsonb,text,boolean),public.phase086_apply_specification_candidate(uuid,bigint,bigint,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase086_start_extraction(uuid,text,text,jsonb),public.phase086_claim_extraction(uuid),public.phase086_cancel_extraction(uuid),public.phase086_extraction_cancel_requested(uuid),public.phase086_complete_extraction(uuid,jsonb),public.phase086_fail_extraction(uuid,text),public.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean),public.phase086_compare_specification_candidate(uuid),public.phase086_review_specification_candidate(uuid,bigint,text,jsonb,text,boolean),public.phase086_apply_specification_candidate(uuid,bigint,bigint,boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.phase086_reconcile_stale_extractions(interval) TO authenticated;
REVOKE ALL ON FUNCTION public.phase086_reconcile_stale_extractions(interval) FROM anon;
COMMIT;
