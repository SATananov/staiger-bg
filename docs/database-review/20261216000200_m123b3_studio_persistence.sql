-- M12.3B.3 REVIEW CANDIDATE. Apply only after disposable DB acceptance and operator approval.
-- No changes to existing branded RPCs, gallery, originals, existing policies or existing records.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN
 IF to_regprocedure('private.user_has_role(uuid,public.user_role)') IS NULL OR NOT EXISTS (
   SELECT 1 FROM pg_trigger WHERE tgrelid=to_regclass('private.media_studio_operations')
   AND tgname='phase_foundation_studio_operation_guard' AND tgfoid=to_regprocedure('private.guard_media_operation_transition()')
   AND tgenabled IN ('O','A') AND NOT tgisinternal
 ) OR NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='machine-images' AND NOT public) THEN
   RAISE EXCEPTION 'STOP: missing Foundation studio guard, role helper or private bucket';
 END IF;
END $$;
CREATE TABLE private.studio_editable_versions (
 asset_id uuid PRIMARY KEY REFERENCES public.media_assets(id) ON DELETE CASCADE,
 machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
 source_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
 source_sha256 text NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
 ai_mode text NOT NULL CHECK (ai_mode IN ('fast','precise','hybrid')),
 settings jsonb NOT NULL,
 logo_sha256 text NOT NULL CHECK (logo_sha256 ~ '^[0-9a-f]{64}$'),
 base_mask bytea NOT NULL CHECK (octet_length(base_mask) BETWEEN 8 AND 6291456),
 edited_mask bytea CHECK (octet_length(edited_mask) BETWEEN 8 AND 6291456),
 base_sha256 text NOT NULL CHECK (base_sha256=encode(sha256(base_mask),'hex')),
 edited_sha256 text CHECK (edited_sha256 IS NOT DISTINCT FROM encode(sha256(edited_mask),'hex')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX studio_editable_versions_source_idx ON private.studio_editable_versions(source_id,machine_id);
ALTER TABLE private.studio_editable_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.studio_editable_versions FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.phase123b3_reserve_studio_version(
  p_actor_id uuid,p_actor_aal text,p_machine_id uuid,p_source_id uuid,p_source_sha256 text,
  p_studio_key text,p_settings jsonb,p_model_sha256 text,p_output_sha256 text,p_byte_size bigint,
  p_width integer,p_height integer,p_mode text,p_base_png text,p_edit_png text,p_logo_sha256 text,p_confirm_unclassified boolean
) RETURNS TABLE(asset_id uuid,operation_token uuid,storage_bucket text,storage_key text,
  processing_status text,sha256 text,was_existing boolean)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth AS $$
DECLARE
  v_machine public.machines%ROWTYPE;
  v_source public.media_assets%ROWTYPE;
  v_existing public.media_assets%ROWTYPE;
  v_operation private.media_studio_operations%ROWTYPE;
  v_owner boolean:=false;
  v_admin boolean:=false;
  v_editor boolean:=false;
  v_role text;
  v_source_url text;
  v_key text;
  v_asset uuid;
  v_token uuid;
  v_base bytea;
  v_edit bytea;
  v_model text;
  v_recipe private.studio_editable_versions%ROWTYPE;
BEGIN
  IF COALESCE(auth.jwt()->>'role','')<>'service_role' OR p_actor_id IS NULL OR p_actor_aal IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'verified server operation required' USING ERRCODE='42501';
  END IF;
  v_owner:=private.user_has_role(p_actor_id,'owner');
  v_admin:=private.user_has_role(p_actor_id,'admin');
  v_editor:=private.user_has_role(p_actor_id,'editor');
  IF NOT (v_owner OR v_admin OR v_editor) THEN RAISE EXCEPTION 'authorized staff actor required' USING ERRCODE='42501'; END IF;

  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='machine-images' AND NOT public) THEN
    RAISE EXCEPTION 'private machine-images bucket required' USING ERRCODE='42501';
  END IF;
  v_model := CASE p_mode WHEN 'fast' THEN 'u2netp' WHEN 'precise' THEN 'birefnet-lite-512-fp32' WHEN 'hybrid' THEN 'hybrid-union-experimental' END;
  IF v_model IS NULL OR p_logo_sha256 IS NULL OR p_logo_sha256 !~ '^[0-9a-f]{64}$' OR p_base_png IS NULL OR length(p_base_png)>8388608 OR length(p_edit_png)>8388608 THEN
    RAISE EXCEPTION 'invalid mask or model' USING ERRCODE='22023';
  END IF;
  v_base:=decode(p_base_png,'base64');
  v_edit:=CASE WHEN p_edit_png IS NULL THEN NULL ELSE decode(p_edit_png,'base64') END;
  IF octet_length(v_base) NOT BETWEEN 8 AND 6291456 OR substring(v_base from 1 for 8)<>decode('89504e470d0a1a0a','hex')
    OR (v_edit IS NOT NULL AND (octet_length(v_edit) NOT BETWEEN 8 AND 6291456 OR substring(v_edit from 1 for 8)<>decode('89504e470d0a1a0a','hex'))) THEN
    RAISE EXCEPTION 'invalid mask bytes' USING ERRCODE='22023';
  END IF;
  IF p_studio_key IS NULL OR p_studio_key !~ '^[0-9a-f]{64}$'
    OR p_source_sha256 IS NULL OR p_source_sha256 !~ '^[0-9a-f]{64}$'
    OR p_model_sha256 IS DISTINCT FROM (CASE p_mode WHEN 'fast' THEN '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8' WHEN 'precise' THEN '1cb0fb360dadd15af77c639085d77a9df67db0c64315560c3de005f676345ac2' WHEN 'hybrid' THEN '2183d45b184acf94be1c67497489e299dc1f7c19c02686fb9f56548385ecc6b5' END)
    OR p_output_sha256 IS NULL OR p_output_sha256 !~ '^[0-9a-f]{64}$'
    OR p_byte_size IS NULL OR p_byte_size NOT BETWEEN 1 AND 20971520
    OR p_width IS NULL OR p_height IS NULL OR p_width NOT BETWEEN 1 AND 20000
    OR p_height NOT BETWEEN 1 AND 20000 OR p_width::bigint*p_height::bigint>4000000
    OR p_settings IS NULL OR jsonb_typeof(p_settings) IS DISTINCT FROM 'object'
    OR NOT (p_settings ?& ARRAY['preset','includeLogo','logoWidthPercent','opacityPercent','marginPercent','position'])
    OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_settings) AS item(key)
      WHERE item.key NOT IN ('preset','includeLogo','logoWidthPercent','opacityPercent','marginPercent','position'))
    OR (SELECT count(*) FROM jsonb_object_keys(p_settings))<>6
    OR p_settings->>'preset' NOT IN ('A_pure_white','B_premium_studio','C_industrial_blue','D_light_gray')
    OR p_settings->>'position' NOT IN ('tl','tc','tr','ml','mc','mr','bl','bc','br')
    OR jsonb_typeof(p_settings->'position') IS DISTINCT FROM 'string'
    OR jsonb_typeof(p_settings->'preset') IS DISTINCT FROM 'string'
    OR jsonb_typeof(p_settings->'includeLogo') IS DISTINCT FROM 'boolean'
    OR jsonb_typeof(p_settings->'logoWidthPercent') IS DISTINCT FROM 'number'
    OR jsonb_typeof(p_settings->'opacityPercent') IS DISTINCT FROM 'number'
    OR jsonb_typeof(p_settings->'marginPercent') IS DISTINCT FROM 'number' THEN
    RAISE EXCEPTION 'invalid studio settings or output metadata' USING ERRCODE='22023';
  END IF;
  IF (p_settings->>'logoWidthPercent')::numeric NOT BETWEEN 8 AND 24
    OR trunc((p_settings->>'logoWidthPercent')::numeric)<>(p_settings->>'logoWidthPercent')::numeric
    OR (p_settings->>'opacityPercent')::numeric NOT BETWEEN 30 AND 90
    OR trunc((p_settings->>'opacityPercent')::numeric)<>(p_settings->>'opacityPercent')::numeric
    OR (p_settings->>'marginPercent')::numeric NOT BETWEEN 1 AND 8
    OR trunc((p_settings->>'marginPercent')::numeric)<>(p_settings->>'marginPercent')::numeric THEN
    RAISE EXCEPTION 'studio settings are outside allowed limits' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_machine FROM public.machines m WHERE m.id=p_machine_id AND m.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR (v_machine.publication_status='published' AND NOT (v_owner OR v_admin)) THEN
    RAISE EXCEPTION 'authorized draft machine required' USING ERRCODE='42501';
  END IF;
  SELECT a.* INTO v_source FROM public.machine_media mm JOIN public.media_assets a ON a.id=mm.media_id
  WHERE mm.machine_id=p_machine_id AND mm.media_id=p_source_id AND mm.deleted_at IS NULL
    AND a.media_kind='image' AND a.variant_name='original' AND a.storage_bucket='media-originals'
    AND a.mime_type IN ('image/jpeg','image/png','image/webp') AND a.deleted_at IS NULL
    AND a.processing_status IN ('review','ready') AND a.review_status<>'rejected'
    AND EXISTS (SELECT 1 FROM public.media_assets t WHERE t.original_asset_id=a.id AND t.variant_name='thumbnail'
      AND t.storage_bucket='machine-images' AND t.mime_type='image/webp'
      AND t.processing_status IN ('review','ready') AND t.deleted_at IS NULL)
    AND (v_owner OR v_admin OR a.source_provenance->>'uploaded_by'=p_actor_id::text)
  FOR UPDATE OF a;
  IF NOT FOUND OR lower(v_source.sha256::text)<>lower(p_source_sha256) THEN
    RAISE EXCEPTION 'authorized original photograph is unavailable' USING ERRCODE='42501';
  END IF;
  v_role:=lower(replace(replace(coalesce(v_source.source_provenance->>'source_media_classification',
    v_source.source_provenance->>'content_role',v_source.source_provenance->>'media_classification',''),' ','_'),'-','_'));
  v_source_url:=lower(coalesce(v_source.source_provenance->>'source_url',''));
  IF v_role ~ '(technical|drawing|diagram|schematic|manual|catalog|certificate|inspection|document|identification_plate|data_plate|serial_plate|nameplate|diagnostic|service_evidence|load_chart|plate)'
    OR coalesce(v_source.original_filename,'') ~* '(technical|drawing|diagram|schematic|manual|catalog|certificate|inspection|document|identification[_ -]?plate|data[_ -]?plate|serial[_ -]?plate|nameplate|diagnostic|load[_ -]?chart|plate|\.pdf$)'
    OR v_source_url ~ '(technical|drawing|diagram|schematic|manual|catalog|certificate|inspection|document|identification[_ -]?plate|data[_ -]?plate|serial[_ -]?plate|nameplate|diagnostic|load[_ -]?chart|plate|\.pdf)'
  THEN RAISE EXCEPTION 'media is excluded from machine-photo studio processing' USING ERRCODE='22023'; END IF;
  IF v_role NOT IN ('machine_photo','machine_photograph','full_machine_photo','equipment_photo',
    'detail_photo','detail_photograph','component_photo','closeup') AND p_confirm_unclassified IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'unclassified photograph requires explicit review confirmation' USING ERRCODE='22023';
  END IF;

  v_key:='studio/'||p_source_id::text||'/'||p_studio_key||'.webp';
  SELECT * INTO v_existing FROM public.media_assets a WHERE a.original_asset_id=p_source_id
    AND a.variant_name='studio' AND a.source_provenance->>'studio_key'=p_studio_key AND a.deleted_at IS NULL FOR UPDATE;
  IF FOUND THEN
    SELECT * INTO v_recipe FROM private.studio_editable_versions r WHERE r.asset_id=v_existing.id;
    IF NOT FOUND OR v_recipe.machine_id<>p_machine_id OR v_recipe.source_id<>p_source_id OR v_recipe.ai_mode<>p_mode
      OR v_recipe.settings<>p_settings OR v_recipe.source_sha256<>p_source_sha256 OR v_recipe.logo_sha256<>p_logo_sha256
      OR v_recipe.base_mask IS DISTINCT FROM v_base OR v_recipe.edited_mask IS DISTINCT FROM v_edit THEN
      RAISE EXCEPTION 'studio recipe does not match reservation' USING ERRCODE='23514';
    END IF;
    IF lower(v_existing.sha256::text)<>lower(p_output_sha256) OR v_existing.storage_key<>v_key OR v_existing.review_status='rejected' THEN
      RAISE EXCEPTION 'studio key does not match stored derivative' USING ERRCODE='23514';
    END IF;
    IF v_existing.processing_status IN ('review','ready') THEN
      RETURN QUERY SELECT v_existing.id,NULL::uuid,v_existing.storage_bucket,v_existing.storage_key,
        v_existing.processing_status,v_existing.sha256::text,true;
      RETURN;
    END IF;
    SELECT * INTO v_operation FROM private.media_studio_operations op WHERE op.asset_id=v_existing.id FOR UPDATE;
    IF NOT FOUND OR v_operation.operation_state<>'reserved' OR v_operation.actor_id<>p_actor_id THEN
      RAISE EXCEPTION 'pending studio operation cannot be resumed by this actor' USING ERRCODE='42501';
    END IF;
    RETURN QUERY SELECT v_existing.id,v_operation.operation_token,v_existing.storage_bucket,
      v_existing.storage_key,v_existing.processing_status,v_existing.sha256::text,true;
    RETURN;
  END IF;

  IF (SELECT count(*) FROM private.studio_editable_versions r WHERE r.source_id=p_source_id)>=10 THEN
    RAISE EXCEPTION 'studio version limit' USING ERRCODE='54000';
  END IF;
  v_asset:=gen_random_uuid();
  INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,original_asset_id,
    review_status,is_public_approved,storage_bucket,original_filename,width_px,height_px,processing_status,
    variant_name,source_provenance,updated_at)
  VALUES(v_asset,v_key,p_output_sha256,'image/webp',p_byte_size,'image',p_source_id,'draft',false,'machine-images',
    'studio-'||left(p_source_id::text,8)||'-'||left(p_studio_key,8)||'.webp',p_width,p_height,'queued','studio',
    jsonb_build_object('engine','staiger-studio-segmentation-v3','studio_key',p_studio_key,'source_sha256',p_source_sha256,
      'model',v_model,'model_sha256',p_model_sha256,'preset',p_settings->>'preset',
      'include_logo',(p_settings->>'includeLogo')::boolean,'ai_mode',p_mode,'manual_mask',v_edit IS NOT NULL,
      'settings',jsonb_build_object('logo_width_percent',p_settings->'logoWidthPercent',
        'opacity_percent',p_settings->'opacityPercent','margin_percent',p_settings->'marginPercent'),
      'uploaded_by',p_actor_id::text,'entity_kind','machine','entity_id',p_machine_id::text,
      'review_note','Private studio derivative; publication approval remains separate.'),clock_timestamp());
  INSERT INTO private.studio_editable_versions(asset_id,machine_id,source_id,source_sha256,ai_mode,settings,logo_sha256,base_mask,edited_mask,base_sha256,edited_sha256)
  VALUES(v_asset,p_machine_id,p_source_id,p_source_sha256,p_mode,p_settings,p_logo_sha256,v_base,v_edit,
    encode(sha256(v_base),'hex'),CASE WHEN v_edit IS NULL THEN NULL ELSE encode(sha256(v_edit),'hex') END);
  INSERT INTO private.media_studio_operations AS op(asset_id,machine_id,source_id,actor_id,source_sha256,
    output_sha256,expected_byte_size,storage_key)
  VALUES(v_asset,p_machine_id,p_source_id,p_actor_id,p_source_sha256,p_output_sha256,p_byte_size,v_key)
  RETURNING op.operation_token INTO v_token;
  RETURN QUERY SELECT v_asset,v_token,'machine-images'::text,v_key,'queued'::text,p_output_sha256,false;
END $$;

CREATE FUNCTION public.phase123b3_complete_studio_version(
  p_operation_token uuid,p_asset_id uuid,p_verified_sha256 text,p_verified_byte_size bigint
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,private,auth,storage AS $$
DECLARE
  v_operation private.media_studio_operations%ROWTYPE;
  v_source public.media_assets%ROWTYPE;
  v_machine public.machines%ROWTYPE;
  v_owner boolean:=false;
  v_admin boolean:=false;
  v_editor boolean:=false;
BEGIN
  IF COALESCE(auth.jwt()->>'role','')<>'service_role' THEN
    RAISE EXCEPTION 'verified server operation required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_operation FROM private.media_studio_operations op
    WHERE op.operation_token=p_operation_token AND op.asset_id=p_asset_id FOR UPDATE;
  IF NOT FOUND OR p_verified_sha256 IS NULL OR p_verified_sha256 !~ '^[0-9a-f]{64}$'
    OR p_verified_byte_size IS NULL OR lower(p_verified_sha256)<>v_operation.output_sha256
    OR p_verified_byte_size<>v_operation.expected_byte_size THEN
    RAISE EXCEPTION 'verified studio object metadata does not match reservation' USING ERRCODE='23514';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM private.studio_editable_versions r WHERE r.asset_id=p_asset_id AND r.machine_id=v_operation.machine_id AND r.source_id=v_operation.source_id AND r.source_sha256=v_operation.source_sha256) OR NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='machine-images' AND NOT public) THEN
    RAISE EXCEPTION 'private editable studio recipe unavailable' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects so WHERE so.bucket_id='machine-images'
    AND so.name=v_operation.storage_key
    AND coalesce(so.metadata->>'mimetype',so.metadata->>'contentType')='image/webp'
    AND CASE WHEN so.metadata->>'size' ~ '^[0-9]+$' THEN (so.metadata->>'size')::bigint=v_operation.expected_byte_size ELSE false END) THEN
    RAISE EXCEPTION 'studio object is not present in private Storage with expected metadata' USING ERRCODE='23503';
  END IF;
  IF v_operation.operation_state='completed' THEN RETURN; END IF;
  v_owner:=private.user_has_role(v_operation.actor_id,'owner');
  v_admin:=private.user_has_role(v_operation.actor_id,'admin');
  v_editor:=private.user_has_role(v_operation.actor_id,'editor');
  IF NOT (v_owner OR v_admin OR v_editor) THEN RAISE EXCEPTION 'studio actor is no longer authorized' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_machine FROM public.machines m WHERE m.id=v_operation.machine_id AND m.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'studio machine is no longer available' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_source FROM public.media_assets o WHERE o.id=v_operation.source_id AND o.variant_name='original'
    AND o.media_kind='image' AND o.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR v_source.sha256::text<>v_operation.source_sha256
    OR (v_machine.publication_status='published' AND NOT(v_owner OR v_admin))
    OR (NOT(v_owner OR v_admin) AND v_source.source_provenance->>'uploaded_by' IS DISTINCT FROM v_operation.actor_id::text)
    OR NOT EXISTS(SELECT 1 FROM public.machine_media mm WHERE mm.machine_id=v_operation.machine_id
      AND mm.media_id=v_operation.source_id AND mm.deleted_at IS NULL) THEN
    RAISE EXCEPTION 'studio source authorization changed before completion' USING ERRCODE='42501';
  END IF;
  UPDATE public.media_assets SET processing_status='review',review_status='draft',is_public_approved=false,updated_at=clock_timestamp()
    WHERE id=p_asset_id AND original_asset_id=v_operation.source_id AND variant_name='studio'
      AND sha256::text=v_operation.output_sha256 AND byte_size=v_operation.expected_byte_size
      AND storage_key=v_operation.storage_key AND storage_bucket='machine-images'
      AND mime_type='image/webp' AND processing_status IN ('queued','failed') AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'reserved studio derivative is unavailable' USING ERRCODE='42501'; END IF;
  UPDATE private.media_studio_operations SET operation_state='completed',completed_at=clock_timestamp()
    WHERE id=v_operation.id;
END $$;

CREATE FUNCTION public.phase123b3_list_studio_versions(p_machine_id uuid,p_source_id uuid)
RETURNS TABLE(asset_id uuid,ai_mode text,preset text,manual_mask boolean,created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth,storage AS $$
 SELECT r.asset_id,r.ai_mode,r.settings->>'preset',r.edited_mask IS NOT NULL,r.created_at
 FROM private.studio_editable_versions r JOIN public.media_assets o ON o.id=r.source_id AND o.sha256::text=r.source_sha256
 JOIN private.media_studio_operations op ON op.asset_id=r.asset_id AND op.operation_state='completed' AND op.machine_id=r.machine_id AND op.source_id=r.source_id
 WHERE r.machine_id=p_machine_id AND r.source_id=p_source_id
 AND o.variant_name='original' AND o.media_kind='image' AND o.storage_bucket='media-originals'
 AND o.processing_status IN ('review','ready') AND o.review_status<>'rejected' AND o.deleted_at IS NULL
 AND EXISTS (SELECT 1 FROM public.phase083_authorized_machine_image_preview(p_machine_id,p_source_id,'thumbnail'))
 AND EXISTS (SELECT 1 FROM storage.buckets WHERE id='machine-images' AND NOT public)
 AND EXISTS (SELECT 1 FROM public.phase122_authorized_studio_preview(p_machine_id,p_source_id,r.asset_id))
 ORDER BY r.created_at DESC,r.asset_id LIMIT 10
$$;
CREATE FUNCTION public.phase123b3_open_studio_version(p_machine_id uuid,p_source_id uuid,p_derivative_id uuid)
RETURNS TABLE(asset_id uuid,ai_mode text,settings jsonb,source_sha256 text,base_png text,edited_png text,base_sha256 text,edited_sha256 text,output_sha256 text,byte_size bigint,storage_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth,storage AS $$
 SELECT r.asset_id,r.ai_mode,r.settings,r.source_sha256,replace(encode(r.base_mask,'base64'),chr(10),''),replace(encode(r.edited_mask,'base64'),chr(10),''),r.base_sha256,r.edited_sha256,d.sha256::text,d.byte_size,d.storage_key
 FROM private.studio_editable_versions r JOIN public.media_assets d ON d.id=r.asset_id
 WHERE r.asset_id=p_derivative_id AND r.machine_id=p_machine_id AND r.source_id=p_source_id
 AND EXISTS (SELECT 1 FROM public.phase123b3_list_studio_versions(p_machine_id,p_source_id) l WHERE l.asset_id=r.asset_id)
$$;
CREATE FUNCTION public.phase123b3_authorized_studio_preview(p_machine_id uuid,p_source_id uuid,p_derivative_id uuid)
RETURNS TABLE(derivative_id uuid,storage_bucket text,storage_key text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private,auth,storage AS $$
 SELECT d.derivative_id,d.storage_bucket,d.storage_key FROM public.phase122_authorized_studio_preview(p_machine_id,p_source_id,p_derivative_id) d
 WHERE EXISTS (SELECT 1 FROM public.phase123b3_list_studio_versions(p_machine_id,p_source_id) l WHERE l.asset_id=p_derivative_id)
$$;
REVOKE ALL ON FUNCTION public.phase123b3_reserve_studio_version(uuid,text,uuid,uuid,text,text,jsonb,text,text,bigint,integer,integer,text,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase123b3_reserve_studio_version(uuid,text,uuid,uuid,text,text,jsonb,text,text,bigint,integer,integer,text,text,text,text,boolean) TO service_role;
REVOKE ALL ON FUNCTION public.phase123b3_complete_studio_version(uuid,uuid,text,bigint) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase123b3_complete_studio_version(uuid,uuid,text,bigint) TO service_role;
REVOKE ALL ON FUNCTION public.phase123b3_list_studio_versions(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase123b3_list_studio_versions(uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.phase123b3_open_studio_version(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase123b3_open_studio_version(uuid,uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.phase123b3_authorized_studio_preview(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.phase123b3_authorized_studio_preview(uuid,uuid,uuid) TO authenticated;
COMMIT;
