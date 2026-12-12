-- Phase 08.6 independent-review corrections. Forward-only; prior migrations remain immutable.
BEGIN;

-- Keep extraction control operations staff-authorized, but reserve evidence persistence
-- for the trusted server processing identity. Server-side calls use the service client.
CREATE OR REPLACE FUNCTION public.phase086_complete_extraction(p_run uuid,p_pages jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE r public.document_extraction_runs%ROWTYPE;page_item jsonb;n integer;chars bigint;result_kind text;
BEGIN
 IF COALESCE(auth.jwt()->>'role','')<>'service_role' THEN RAISE EXCEPTION 'trusted extraction processor required' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM public.document_extraction_runs WHERE id=p_run FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'extraction unavailable' USING ERRCODE='42501';END IF;
 IF r.status<>'processing' THEN RAISE EXCEPTION 'operation is no longer processing' USING ERRCODE='55000';END IF;
 IF r.cancellation_requested_at IS NOT NULL THEN UPDATE public.document_extraction_runs SET status='cancelled',error_code='cancelled',completed_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run;INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type,details) VALUES(p_run,r.document_family_id,r.initiated_by,'cancelled',jsonb_build_object('processor','trusted_server'));RETURN jsonb_build_object('status','cancelled');END IF;
 IF jsonb_typeof(p_pages) IS DISTINCT FROM 'array' OR jsonb_array_length(p_pages)>200 THEN RAISE EXCEPTION 'invalid extraction page count' USING ERRCODE='22023';END IF;
 SELECT count(*),COALESCE(sum(length(p->>'text')),0) INTO n,chars FROM jsonb_array_elements(p_pages) p;
 IF chars>2000000 THEN RAISE EXCEPTION 'extracted text exceeds limit' USING ERRCODE='54000';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) p WHERE jsonb_typeof(p) IS DISTINCT FROM 'object' OR (p->>'page') !~ '^[0-9]+$' OR (p->>'page')::integer NOT BETWEEN 1 AND 200 OR jsonb_typeof(p->'lines') IS DISTINCT FROM 'array' OR jsonb_typeof(p->'text') IS DISTINCT FROM 'string' OR length(p->>'text')>100000 OR jsonb_array_length(p->'lines')>3000) THEN RAISE EXCEPTION 'invalid extracted page' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT p->>'page' FROM jsonb_array_elements(p_pages) p GROUP BY p->>'page' HAVING count(*)>1) THEN RAISE EXCEPTION 'duplicate extracted page' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) p CROSS JOIN LATERAL jsonb_array_elements(p->'lines') l WHERE jsonb_typeof(l) IS DISTINCT FROM 'object' OR jsonb_typeof(l->'id') IS DISTINCT FROM 'string' OR jsonb_typeof(l->'text') IS DISTINCT FROM 'string' OR length(l->>'id') NOT BETWEEN 1 AND 80 OR length(l->>'text')>4000 OR position(l->>'text' in p->>'text')=0 OR jsonb_typeof(l->'bbox') IS DISTINCT FROM 'object' OR EXISTS(SELECT 1 FROM (SELECT key FROM (VALUES ('x'),('y'),('width'),('height')) AS keys(key)) k WHERE jsonb_typeof(l->'bbox'->k.key) IS DISTINCT FROM 'number' OR (l->'bbox'->>k.key)::numeric<0 OR (l->'bbox'->>k.key)::numeric>10000) ) THEN RAISE EXCEPTION 'invalid extracted line evidence' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) p CROSS JOIN LATERAL jsonb_array_elements(p->'lines') l GROUP BY p->>'page',l->>'id' HAVING count(*)>1) THEN RAISE EXCEPTION 'duplicate extracted line id' USING ERRCODE='22023';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.technical_document_versions v JOIN public.media_assets a ON a.id=v.media_asset_id WHERE v.id=r.document_version_id AND a.id=r.source_asset_id AND lower(replace(a.sha256::text,chr(92)||'x',''))=r.source_sha256 AND private.phase085_document_version_available(v.id)) THEN RAISE EXCEPTION 'immutable source identity changed' USING ERRCODE='55000';END IF;
 result_kind:=CASE WHEN NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_pages) x WHERE length(btrim(x->>'text'))>0) THEN 'no_native_text' ELSE 'native_text' END;
 FOR page_item IN SELECT value FROM jsonb_array_elements(p_pages) LOOP INSERT INTO public.document_extracted_pages(run_id,page_number,page_text,lines) VALUES(p_run,(page_item->>'page')::integer,page_item->>'text',page_item->'lines');END LOOP;
 UPDATE public.document_extraction_runs SET status='completed',result_class=result_kind,completed_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run;
 INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type,details) VALUES(p_run,r.document_family_id,r.initiated_by,'completed',jsonb_build_object('page_count',n,'text_characters',chars,'result_class',result_kind,'processor','trusted_server'));
 RETURN jsonb_build_object('status','completed','result_class',result_kind,'page_count',n,'text_characters',chars);
END $$;
CREATE OR REPLACE FUNCTION public.phase086_fail_extraction(p_run uuid,p_error text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE r public.document_extraction_runs%ROWTYPE;new_status text;
BEGIN
 IF COALESCE(auth.jwt()->>'role','')<>'service_role' THEN RAISE EXCEPTION 'trusted extraction processor required' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM public.document_extraction_runs WHERE id=p_run FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'extraction unavailable' USING ERRCODE='42501';END IF;
 IF r.status NOT IN('queued','processing') THEN RETURN r.status;END IF;
 IF p_error NOT IN('source_changed','unsupported_pdf','page_limit','text_limit','processing_timeout','cancelled','processing_failed') THEN RAISE EXCEPTION 'invalid extraction error code' USING ERRCODE='22023';END IF;
 new_status:=CASE WHEN p_error='cancelled' OR r.cancellation_requested_at IS NOT NULL THEN 'cancelled' ELSE 'failed' END;
 UPDATE public.document_extraction_runs SET status=new_status,error_code=CASE WHEN new_status='cancelled' THEN 'cancelled' ELSE p_error END,completed_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_run;
 INSERT INTO public.document_extraction_events(run_id,document_family_id,actor_id,event_type,details) VALUES(p_run,r.document_family_id,r.initiated_by,CASE WHEN new_status='cancelled' THEN 'cancelled' ELSE 'failed' END,jsonb_build_object('error_code',CASE WHEN new_status='cancelled' THEN 'cancelled' ELSE p_error END,'processor','trusted_server'));RETURN new_status;
END $$;
REVOKE ALL ON FUNCTION public.phase086_complete_extraction(uuid,jsonb),public.phase086_fail_extraction(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase086_complete_extraction(uuid,jsonb),public.phase086_fail_extraction(uuid,text) TO service_role;

ALTER TABLE public.technical_specification_candidates ADD COLUMN IF NOT EXISTS reviewed_machine_row_version bigint;
ALTER TABLE public.technical_specification_candidates ADD COLUMN IF NOT EXISTS reviewed_proposed_value jsonb;
ALTER TABLE public.technical_specification_candidates ADD COLUMN IF NOT EXISTS reviewed_comparison jsonb;
ALTER TABLE public.technical_specification_candidates ADD COLUMN IF NOT EXISTS reviewed_definition_snapshot jsonb;
ALTER TABLE public.technical_specification_candidates ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT;
ALTER TABLE public.technical_specification_candidates ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE public.technical_specification_candidates ADD COLUMN IF NOT EXISTS validation_state text NOT NULL DEFAULT 'unvalidated' CHECK(validation_state IN('unvalidated','valid','unresolved'));
ALTER TABLE public.technical_specification_candidates ADD COLUMN IF NOT EXISTS validation_error_code text CHECK(validation_error_code IS NULL OR length(validation_error_code)<=80);

CREATE OR REPLACE FUNCTION public.phase086_create_specification_candidate(p_run uuid,p_page integer,p_line text,p_excerpt text,p_label text,p_original_value text,p_original_unit text,p_definition uuid,p_proposed jsonb,p_proposed_unit text,p_machine uuid,p_applicability_note text,p_applicability_confirmed boolean) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE r public.document_extraction_runs%ROWTYPE;f public.technical_document_families%ROWTYPE;m public.machines%ROWTYPE;d public.specification_definitions%ROWTYPE;locator jsonb;line_ev jsonb;cid uuid;allowed_category boolean;dry_error text;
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
 IF NOT FOUND THEN RAISE EXCEPTION 'editable draft machine unavailable' USING ERRCODE='42501';END IF;
 SELECT * INTO d FROM public.specification_definitions WHERE id=p_definition AND category_id=m.category_id AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'specification definition incompatible with machine category' USING ERRCODE='23503';END IF;
 IF f.manufacturer_id IS NOT NULL AND f.manufacturer_id IS DISTINCT FROM m.manufacturer_id THEN RAISE EXCEPTION 'document manufacturer conflicts with target machine' USING ERRCODE='23514';END IF;
 IF f.applicable_model IS NOT NULL AND lower(f.applicable_model)<>lower(COALESCE(m.model,'')) THEN RAISE EXCEPTION 'document model applicability conflicts with target machine' USING ERRCODE='23514';END IF;
 IF EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=f.id AND deleted_at IS NULL) AND NOT EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=f.id AND category_id=m.category_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'document category applicability conflicts with target machine' USING ERRCODE='23514';END IF;
 IF p_applicability_confirmed IS DISTINCT FROM true OR length(btrim(p_applicability_note)) NOT BETWEEN 12 AND 1000 OR jsonb_typeof(p_proposed) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'explicit applicability and typed proposal are required' USING ERRCODE='22023';END IF;
 INSERT INTO public.technical_specification_candidates(run_id,document_family_id,document_version_id,source_asset_id,source_sha256,source_page,source_location,source_excerpt,original_field_label,original_value,original_unit,definition_id,proposed_value,proposed_unit,extraction_method,confidence,confidence_meaning,target_machine_id,target_machine_row_version,applicability_note,applicability_confirmed_by,created_by,validation_state)
 VALUES(p_run,r.document_family_id,r.document_version_id,r.source_asset_id,r.source_sha256,p_page,jsonb_build_object('line_id',p_line,'bbox',line_ev->'bbox'),p_excerpt,p_label,p_original_value,p_original_unit,p_definition,p_proposed || CASE WHEN p_proposed_unit IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('value_unit',p_proposed_unit) END,p_proposed_unit,'human_selected_native_pdf_text',NULL,'No automated model score is produced; a human selected this source line and proposed the value.',p_machine,m.row_version,p_applicability_note,auth.uid(),auth.uid(),'unvalidated') RETURNING id INTO cid;
 BEGIN
  PERFORM public.phase082_save_machine_specifications(m.id,m.row_version,jsonb_build_array((p_proposed || CASE WHEN p_proposed_unit IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('value_unit',p_proposed_unit) END) || jsonb_build_object('definition_id',p_definition,'raw_value',p_original_value)));
  RAISE EXCEPTION 'phase086_validation_rollback' USING ERRCODE='P0001';
 EXCEPTION WHEN SQLSTATE 'P0001' THEN
  IF SQLERRM='phase086_validation_rollback' THEN UPDATE public.technical_specification_candidates SET validation_state='valid' WHERE id=cid;
  ELSE UPDATE public.technical_specification_candidates SET validation_state='unresolved',validation_error_code='invalid_typed_proposal' WHERE id=cid;END IF;
 WHEN OTHERS THEN UPDATE public.technical_specification_candidates SET validation_state='unresolved',validation_error_code='invalid_typed_proposal' WHERE id=cid;
 END;
 INSERT INTO public.technical_specification_candidate_events(candidate_id,document_family_id,actor_id,event_type,after_state) VALUES(cid,r.document_family_id,auth.uid(),'created',jsonb_build_object('status','pending_review','definition_id',p_definition,'machine_id',p_machine,'source_page',p_page,'validation_state',(SELECT validation_state FROM public.technical_specification_candidates WHERE id=cid)));RETURN cid;
END $$;

CREATE OR REPLACE FUNCTION public.phase086_review_specification_candidate(p_candidate uuid,p_expected_version bigint,p_decision text,p_corrected jsonb DEFAULT NULL,p_reason text DEFAULT NULL,p_conflict_reviewed boolean DEFAULT false) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE c public.technical_specification_candidates%ROWTYPE;comp jsonb;newval jsonb;m public.machines%ROWTYPE;d public.specification_definitions%ROWTYPE;f public.technical_document_families%ROWTYPE;dry_error text;new_version bigint;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin')) THEN RAISE EXCEPTION 'Owner or Administrator review required' USING ERRCODE='42501';END IF;
 SELECT * INTO c FROM public.technical_specification_candidates WHERE id=p_candidate FOR UPDATE;
 IF NOT FOUND OR NOT private.phase086_can_manage_family(c.document_family_id) THEN RAISE EXCEPTION 'candidate unavailable' USING ERRCODE='42501';END IF;
 IF c.row_version<>p_expected_version OR c.status NOT IN('pending_review','confirmed','corrected') THEN RAISE EXCEPTION 'stale or closed candidate' USING ERRCODE='40001';END IF;
 IF p_decision NOT IN('confirm','correct','reject') THEN RAISE EXCEPTION 'invalid decision' USING ERRCODE='22023';END IF;
 IF p_decision='reject' AND p_reason IS NOT NULL AND length(p_reason)>1000 THEN RAISE EXCEPTION 'reason too long' USING ERRCODE='22023';END IF;
 IF p_decision='correct' AND (jsonb_typeof(p_corrected) IS DISTINCT FROM 'object' OR length(COALESCE(p_reason,''))<8) THEN RAISE EXCEPTION 'explicit corrected value and reason required' USING ERRCODE='22023';END IF;
 newval:=CASE WHEN p_decision='correct' THEN p_corrected ELSE c.proposed_value END;
 SELECT * INTO m FROM public.machines WHERE id=c.target_machine_id FOR UPDATE;
 IF NOT FOUND OR m.deleted_at IS NOT NULL OR m.publication_status<>'draft' THEN RAISE EXCEPTION 'draft machine unavailable' USING ERRCODE='40001';END IF;
 SELECT * INTO d FROM public.specification_definitions WHERE id=c.definition_id AND category_id=m.category_id AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'definition is no longer applicable' USING ERRCODE='23514';END IF;
 IF EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=c.document_family_id AND deleted_at IS NULL) AND NOT EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=c.document_family_id AND category_id=m.category_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'document category applicability changed since review' USING ERRCODE='23514';END IF;
 SELECT * INTO f FROM public.technical_document_families WHERE id=c.document_family_id;
 IF f.manufacturer_id IS NOT NULL AND f.manufacturer_id IS DISTINCT FROM m.manufacturer_id OR f.applicable_model IS NOT NULL AND lower(f.applicable_model)<>lower(COALESCE(m.model,'')) THEN RAISE EXCEPTION 'document manufacturer/model applicability changed since creation' USING ERRCODE='23514';END IF;
 IF p_decision IN('confirm','correct') THEN
  IF p_decision='confirm' AND c.validation_state<>'valid' THEN RAISE EXCEPTION 'candidate proposal remains unresolved; correct it before approval' USING ERRCODE='23514';END IF;
  IF p_decision='correct' THEN
   BEGIN PERFORM public.phase082_save_machine_specifications(m.id,m.row_version,jsonb_build_array(newval||jsonb_build_object('definition_id',c.definition_id,'raw_value',c.original_value)));RAISE EXCEPTION 'phase086_validation_rollback' USING ERRCODE='P0001';
   EXCEPTION WHEN SQLSTATE 'P0001' THEN IF SQLERRM='phase086_validation_rollback' THEN NULL;ELSE RAISE;END IF;END;
  END IF;
  UPDATE public.technical_specification_candidates SET proposed_value=newval WHERE id=p_candidate;
  comp:=private.phase086_compare_candidate(p_candidate);
  IF comp->>'state' IN('conflict','ambiguous_unit') AND p_conflict_reviewed IS DISTINCT FROM true THEN RAISE EXCEPTION 'conflict requires explicit review' USING ERRCODE='23514';END IF;
 END IF;
 UPDATE public.technical_specification_candidates SET proposed_value=newval,status=CASE p_decision WHEN 'confirm' THEN 'confirmed' WHEN 'correct' THEN 'corrected' ELSE 'rejected' END,conflict_reviewed=COALESCE(p_conflict_reviewed,false),rejection_reason=CASE WHEN p_decision='reject' THEN p_reason ELSE NULL END,proposed_unit=NULLIF(newval->>'value_unit',''),validation_state=CASE WHEN p_decision='correct' THEN 'valid' ELSE validation_state END,validation_error_code=CASE WHEN p_decision='correct' THEN NULL ELSE validation_error_code END,reviewed_machine_row_version=m.row_version,reviewed_proposed_value=newval,reviewed_comparison=COALESCE(comp,'{}'::jsonb),reviewed_definition_snapshot=to_jsonb(d),reviewed_by=auth.uid(),reviewed_at=clock_timestamp(),decided_by=auth.uid(),decided_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_candidate RETURNING row_version INTO new_version;
 INSERT INTO public.technical_specification_candidate_events(candidate_id,document_family_id,actor_id,event_type,before_state,after_state) VALUES(p_candidate,c.document_family_id,auth.uid(),CASE p_decision WHEN 'confirm' THEN 'confirmed' WHEN 'correct' THEN 'corrected' ELSE 'rejected' END,jsonb_build_object('status',c.status,'proposed_value',c.proposed_value,'machine_row_version',c.reviewed_machine_row_version,'comparison',c.reviewed_comparison),jsonb_build_object('status',CASE p_decision WHEN 'confirm' THEN 'confirmed' WHEN 'correct' THEN 'corrected' ELSE 'rejected' END,'proposed_value',newval,'reason',p_reason,'conflict_reviewed',p_conflict_reviewed,'machine_row_version',m.row_version,'comparison',comp));RETURN new_version;
END $$;

CREATE OR REPLACE FUNCTION public.phase086_apply_specification_candidate(p_candidate uuid,p_candidate_version bigint,p_machine_version bigint,p_allow_confidential_transfer boolean DEFAULT false) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE c public.technical_specification_candidates%ROWTYPE;m public.machines%ROWTYPE;f public.technical_document_families%ROWTYPE;d public.specification_definitions%ROWTYPE;newver bigint;current_comp jsonb;
BEGIN
 IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2' OR NOT(private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RAISE EXCEPTION 'verified staff required' USING ERRCODE='42501';END IF;
 SELECT * INTO c FROM public.technical_specification_candidates WHERE id=p_candidate FOR UPDATE;
 IF NOT FOUND OR c.row_version<>p_candidate_version OR c.status NOT IN('confirmed','corrected') OR c.validation_state<>'valid' OR c.reviewed_at IS NULL OR c.reviewed_machine_row_version IS NULL OR NOT private.phase086_can_manage_family(c.document_family_id) THEN RAISE EXCEPTION 'reviewed candidate unavailable' USING ERRCODE='42501';END IF;
 SELECT * INTO f FROM public.technical_document_families WHERE id=c.document_family_id;
 IF f.access_classification='owner_only' AND (NOT private.has_role('owner') OR p_allow_confidential_transfer IS DISTINCT FROM true) THEN RAISE EXCEPTION 'Owner must explicitly authorize confidential data transfer' USING ERRCODE='42501';END IF;
 SELECT * INTO m FROM public.machines WHERE id=c.target_machine_id FOR UPDATE;
 IF NOT FOUND OR m.deleted_at IS NOT NULL OR m.publication_status<>'draft' OR m.row_version<>p_machine_version OR m.row_version<>c.reviewed_machine_row_version OR c.proposed_value IS DISTINCT FROM c.reviewed_proposed_value OR m.category_id<>(SELECT category_id FROM public.specification_definitions WHERE id=c.definition_id) THEN RAISE EXCEPTION 'machine or proposal changed since review; renew review' USING ERRCODE='40001';END IF;
 SELECT * INTO d FROM public.specification_definitions WHERE id=c.definition_id;
 IF to_jsonb(d) IS DISTINCT FROM c.reviewed_definition_snapshot THEN RAISE EXCEPTION 'specification definition changed since review' USING ERRCODE='40001';END IF;
 current_comp:=private.phase086_compare_candidate(p_candidate);
 IF current_comp IS DISTINCT FROM c.reviewed_comparison THEN RAISE EXCEPTION 'existing specification changed since review; renew review' USING ERRCODE='40001';END IF;
 IF f.manufacturer_id IS NOT NULL AND f.manufacturer_id IS DISTINCT FROM m.manufacturer_id OR f.applicable_model IS NOT NULL AND lower(f.applicable_model)<>lower(COALESCE(m.model,'')) THEN RAISE EXCEPTION 'machine applicability changed since review' USING ERRCODE='23514';END IF;
 IF EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=f.id AND deleted_at IS NULL) AND NOT EXISTS(SELECT 1 FROM public.technical_document_categories WHERE family_id=f.id AND category_id=m.category_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'document category applicability changed since review' USING ERRCODE='23514';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.document_extraction_runs r JOIN public.technical_document_versions t ON t.id=r.document_version_id WHERE r.id=c.run_id AND r.status='completed' AND r.source_sha256=c.source_sha256 AND t.id=c.document_version_id AND private.phase085_document_version_available(t.id)) THEN RAISE EXCEPTION 'source version unavailable' USING ERRCODE='55000';END IF;
 SELECT row_version INTO newver FROM public.phase082_save_machine_specifications(m.id,p_machine_version,jsonb_build_array(c.proposed_value||jsonb_build_object('definition_id',c.definition_id,'raw_value',c.original_value)));
 UPDATE public.technical_specification_candidates SET status='applied',applied_at=clock_timestamp(),row_version=row_version+1 WHERE id=p_candidate;
 INSERT INTO public.technical_specification_candidate_events(candidate_id,document_family_id,actor_id,event_type,before_state,after_state) VALUES(p_candidate,c.document_family_id,auth.uid(),'applied',jsonb_build_object('status',c.status),jsonb_build_object('status','applied','machine_id',m.id,'new_machine_version',newver));RETURN newver;
END $$;

REVOKE ALL ON FUNCTION public.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean),public.phase086_review_specification_candidate(uuid,bigint,text,jsonb,text,boolean),public.phase086_apply_specification_candidate(uuid,bigint,bigint,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.phase086_create_specification_candidate(uuid,integer,text,text,text,text,text,uuid,jsonb,text,uuid,text,boolean),public.phase086_review_specification_candidate(uuid,bigint,text,jsonb,text,boolean),public.phase086_apply_specification_candidate(uuid,bigint,bigint,boolean) TO authenticated;
COMMIT;






