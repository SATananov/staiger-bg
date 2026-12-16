-- M12.2B: private, single-image studio derivatives. Publication and gallery
-- membership remain separate. Existing branded records and operations remain intact.

ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_variant_name_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_variant_name_check
  CHECK (variant_name IN ('original','main','thumbnail','branded','studio'));

ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_media_bucket_match_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_media_bucket_match_check CHECK (
  storage_bucket IS NULL OR
  (variant_name = 'original' AND (
    (media_kind = 'private_document' AND storage_bucket = 'private-documents') OR
    (media_kind = 'document' AND storage_bucket = 'machine-documents') OR
    (media_kind IN ('image','company','project','category') AND storage_bucket = 'media-originals')
  )) OR
  (variant_name IN ('main','thumbnail') AND mime_type = 'image/webp' AND (
    (media_kind = 'image' AND storage_bucket = 'machine-images') OR
    (media_kind = 'category' AND storage_bucket = 'category-images') OR
    (media_kind = 'company' AND storage_bucket = 'company-assets') OR
    (media_kind = 'project' AND storage_bucket = 'project-images')
  )) OR
  (variant_name IN ('branded','studio') AND media_kind = 'image' AND storage_bucket = 'machine-images' AND mime_type = 'image/webp')
);

-- A studio image can never become public. Keep the existing branded check intact.
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_studio_private_check
  CHECK (variant_name <> 'studio' OR (NOT is_public_approved AND storage_bucket = 'machine-images' AND mime_type = 'image/webp'));

DROP INDEX IF EXISTS public.media_assets_one_variant_idx;
CREATE UNIQUE INDEX media_assets_one_variant_idx
  ON public.media_assets(original_asset_id, variant_name)
  WHERE original_asset_id IS NOT NULL AND variant_name NOT IN ('branded','studio');
CREATE UNIQUE INDEX IF NOT EXISTS media_assets_one_studio_key_idx
  ON public.media_assets(original_asset_id, (source_provenance->>'studio_key'))
  WHERE original_asset_id IS NOT NULL AND variant_name = 'studio' AND deleted_at IS NULL;

CREATE TABLE private.media_studio_operations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL UNIQUE REFERENCES public.media_assets(id) ON DELETE CASCADE,
  machine_id uuid NOT NULL REFERENCES public.machines(id) ON DELETE RESTRICT,
  source_id uuid NOT NULL REFERENCES public.media_assets(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL,
  source_sha256 text NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
  output_sha256 text NOT NULL CHECK (output_sha256 ~ '^[0-9a-f]{64}$'),
  expected_byte_size bigint NOT NULL CHECK (expected_byte_size BETWEEN 1 AND 20971520),
  storage_key text NOT NULL UNIQUE,
  operation_state text NOT NULL DEFAULT 'reserved' CHECK (operation_state IN ('reserved','completed')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  completed_at timestamptz
);
ALTER TABLE private.media_studio_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.media_studio_operations FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON private.media_studio_operations TO service_role;

CREATE OR REPLACE FUNCTION public.phase122_authorized_studio_preview(
  p_machine_id uuid,p_source_id uuid,p_derivative_id uuid
) RETURNS TABLE(derivative_id uuid,storage_bucket text,storage_key text)
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RETURN; END IF;
  RETURN QUERY
  SELECT d.id,d.storage_bucket,d.storage_key
  FROM public.machines m
  JOIN public.machine_media mm ON mm.machine_id=m.id AND mm.media_id=p_source_id AND mm.deleted_at IS NULL
  JOIN public.media_assets o ON o.id=mm.media_id AND o.variant_name='original' AND o.media_kind='image' AND o.deleted_at IS NULL
  JOIN public.media_assets d ON d.id=p_derivative_id AND d.original_asset_id=o.id AND d.variant_name='studio'
    AND d.media_kind='image' AND d.storage_bucket='machine-images' AND d.mime_type='image/webp'
    AND d.processing_status IN ('review','ready') AND d.review_status<>'rejected'
    AND NOT d.is_public_approved AND d.deleted_at IS NULL
  WHERE m.id=p_machine_id AND m.deleted_at IS NULL
    AND (m.publication_status='draft' OR private.has_role('owner') OR private.has_role('admin'))
    AND (private.has_role('owner') OR private.has_role('admin') OR o.source_provenance->>'uploaded_by'=auth.uid()::text)
  LIMIT 1;
END $$;

CREATE OR REPLACE FUNCTION public.phase122_list_studio_variants(p_machine_id uuid,p_source_id uuid)
RETURNS TABLE(asset_id uuid,sha256 text,byte_size bigint,width_px integer,height_px integer,
  review_status text,preset text,include_logo boolean,model_name text,created_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path=pg_catalog,public,private,auth AS $$
BEGIN
  IF auth.uid() IS NULL OR COALESCE(auth.jwt()->>'aal','aal1')<>'aal2'
    OR NOT (private.has_role('owner') OR private.has_role('admin') OR private.has_role('editor')) THEN RETURN; END IF;
  RETURN QUERY
  SELECT d.id,d.sha256::text,d.byte_size,d.width_px,d.height_px,d.review_status::text,
    d.source_provenance->>'preset',COALESCE((d.source_provenance->>'include_logo')::boolean,false),
    d.source_provenance->>'model',d.created_at
  FROM public.machines m
  JOIN public.machine_media mm ON mm.machine_id=m.id AND mm.media_id=p_source_id AND mm.deleted_at IS NULL
  JOIN public.media_assets o ON o.id=mm.media_id AND o.variant_name='original' AND o.media_kind='image' AND o.deleted_at IS NULL
  JOIN public.media_assets d ON d.original_asset_id=o.id AND d.variant_name='studio' AND d.media_kind='image'
    AND d.storage_bucket='machine-images' AND d.mime_type='image/webp'
    AND d.processing_status IN ('review','ready') AND d.review_status<>'rejected'
    AND NOT d.is_public_approved AND d.deleted_at IS NULL
  WHERE m.id=p_machine_id AND m.deleted_at IS NULL
    AND (m.publication_status='draft' OR private.has_role('owner') OR private.has_role('admin'))
    AND (private.has_role('owner') OR private.has_role('admin') OR o.source_provenance->>'uploaded_by'=auth.uid()::text)
  ORDER BY d.created_at DESC,d.id;
END $$;

CREATE OR REPLACE FUNCTION public.phase122_reserve_studio_variant(
  p_actor_id uuid,p_actor_aal text,p_machine_id uuid,p_source_id uuid,p_source_sha256 text,
  p_studio_key text,p_settings jsonb,p_model_sha256 text,p_output_sha256 text,p_byte_size bigint,
  p_width integer,p_height integer,p_confirm_unclassified boolean DEFAULT false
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
BEGIN
  IF COALESCE(auth.jwt()->>'role','')<>'service_role' OR p_actor_id IS NULL OR p_actor_aal IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'verified server operation required' USING ERRCODE='42501';
  END IF;
  SELECT coalesce(bool_or(role='owner'),false),coalesce(bool_or(role='admin'),false),coalesce(bool_or(role='editor'),false)
    INTO v_owner,v_admin,v_editor FROM private.user_roles WHERE user_id=p_actor_id;
  IF NOT (v_owner OR v_admin OR v_editor) THEN RAISE EXCEPTION 'authorized staff actor required' USING ERRCODE='42501'; END IF;

  IF p_studio_key IS NULL OR p_studio_key !~ '^[0-9a-f]{64}$'
    OR p_source_sha256 IS NULL OR p_source_sha256 !~ '^[0-9a-f]{64}$'
    OR p_model_sha256 IS DISTINCT FROM '58f621f00f5d756097615970a88a791584600dcf7c45b18a0a6267535a1ebd3c'
    OR p_output_sha256 IS NULL OR p_output_sha256 !~ '^[0-9a-f]{64}$'
    OR p_byte_size IS NULL OR p_byte_size NOT BETWEEN 1 AND 20971520
    OR p_width IS NULL OR p_height IS NULL OR p_width NOT BETWEEN 1 AND 20000
    OR p_height NOT BETWEEN 1 AND 20000 OR p_width::bigint*p_height::bigint>40000000
    OR p_settings IS NULL OR jsonb_typeof(p_settings) IS DISTINCT FROM 'object'
    OR NOT (p_settings ?& ARRAY['preset','includeLogo','logoWidthPercent','opacityPercent','marginPercent','model'])
    OR EXISTS (SELECT 1 FROM jsonb_object_keys(p_settings) AS item(key)
      WHERE item.key NOT IN ('preset','includeLogo','logoWidthPercent','opacityPercent','marginPercent','model'))
    OR (SELECT count(*) FROM jsonb_object_keys(p_settings))<>6
    OR p_settings->>'preset' NOT IN ('A_pure_white','B_premium_studio','C_industrial_blue')
    OR p_settings->>'model' <> 'birefnet-general'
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
    'detail_photo','detail_photograph','component_photo','closeup') AND NOT p_confirm_unclassified THEN
    RAISE EXCEPTION 'unclassified photograph requires explicit review confirmation' USING ERRCODE='22023';
  END IF;

  v_key:='studio/'||p_source_id::text||'/'||p_studio_key||'.webp';
  SELECT * INTO v_existing FROM public.media_assets a WHERE a.original_asset_id=p_source_id
    AND a.variant_name='studio' AND a.source_provenance->>'studio_key'=p_studio_key AND a.deleted_at IS NULL FOR UPDATE;
  IF FOUND THEN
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

  v_asset:=gen_random_uuid();
  INSERT INTO public.media_assets(id,storage_key,sha256,mime_type,byte_size,media_kind,original_asset_id,
    review_status,is_public_approved,storage_bucket,original_filename,width_px,height_px,processing_status,
    variant_name,source_provenance,updated_at)
  VALUES(v_asset,v_key,p_output_sha256,'image/webp',p_byte_size,'image',p_source_id,'draft',false,'machine-images',
    'studio-'||left(p_source_id::text,8)||'-'||left(p_studio_key,8)||'.webp',p_width,p_height,'queued','studio',
    jsonb_build_object('engine','staiger-studio-v1','studio_key',p_studio_key,'source_sha256',p_source_sha256,
      'model','birefnet-general','model_sha256',p_model_sha256,'preset',p_settings->>'preset',
      'include_logo',(p_settings->>'includeLogo')::boolean,
      'settings',jsonb_build_object('logo_width_percent',p_settings->'logoWidthPercent',
        'opacity_percent',p_settings->'opacityPercent','margin_percent',p_settings->'marginPercent'),
      'uploaded_by',p_actor_id::text,'entity_kind','machine','entity_id',p_machine_id::text,
      'review_note','Private studio derivative; publication approval remains separate.'),clock_timestamp());
  INSERT INTO private.media_studio_operations AS op(asset_id,machine_id,source_id,actor_id,source_sha256,
    output_sha256,expected_byte_size,storage_key)
  VALUES(v_asset,p_machine_id,p_source_id,p_actor_id,p_source_sha256,p_output_sha256,p_byte_size,v_key)
  RETURNING op.operation_token INTO v_token;
  RETURN QUERY SELECT v_asset,v_token,'machine-images'::text,v_key,'queued'::text,p_output_sha256,false;
END $$;

CREATE OR REPLACE FUNCTION public.phase122_complete_studio_variant(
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
  IF NOT EXISTS (SELECT 1 FROM storage.objects so WHERE so.bucket_id='machine-images'
    AND so.name=v_operation.storage_key
    AND coalesce(so.metadata->>'mimetype',so.metadata->>'contentType')='image/webp'
    AND CASE WHEN so.metadata->>'size' ~ '^[0-9]+$' THEN (so.metadata->>'size')::bigint=v_operation.expected_byte_size ELSE false END) THEN
    RAISE EXCEPTION 'studio object is not present in private Storage with expected metadata' USING ERRCODE='23503';
  END IF;
  IF v_operation.operation_state='completed' THEN RETURN; END IF;
  SELECT coalesce(bool_or(role='owner'),false),coalesce(bool_or(role='admin'),false),coalesce(bool_or(role='editor'),false)
    INTO v_owner,v_admin,v_editor FROM private.user_roles WHERE user_id=v_operation.actor_id;
  IF NOT (v_owner OR v_admin OR v_editor) THEN RAISE EXCEPTION 'studio actor is no longer authorized' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_machine FROM public.machines m WHERE m.id=v_operation.machine_id AND m.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'studio machine is no longer available' USING ERRCODE='42501'; END IF;
  SELECT * INTO v_source FROM public.media_assets o WHERE o.id=v_operation.source_id AND o.variant_name='original'
    AND o.media_kind='image' AND o.deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND OR v_source.sha256::text<>v_operation.source_sha256
    OR (v_machine.publication_status='published' AND NOT(v_owner OR v_admin))
    OR (NOT(v_owner OR v_admin) AND v_source.source_provenance->>'uploaded_by'<>v_operation.actor_id::text)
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

REVOKE ALL ON FUNCTION public.phase122_authorized_studio_preview(uuid,uuid,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.phase122_list_studio_variants(uuid,uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.phase122_reserve_studio_variant(uuid,text,uuid,uuid,text,text,jsonb,text,text,bigint,integer,integer,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.phase122_complete_studio_variant(uuid,uuid,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase122_authorized_studio_preview(uuid,uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.phase122_list_studio_variants(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.phase122_reserve_studio_variant(uuid,text,uuid,uuid,text,text,jsonb,text,text,bigint,integer,integer,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.phase122_complete_studio_variant(uuid,uuid,text,bigint) TO service_role;

INSERT INTO supabase_migrations.schema_migrations(version,name,statements)
VALUES('20261214000100','m12_2b_private_studio',ARRAY['Bounded local BiRefNet studio renderer and private studio derivative lifecycle'])
ON CONFLICT(version) DO NOTHING;

COMMENT ON FUNCTION public.phase122_reserve_studio_variant(uuid,text,uuid,uuid,text,text,jsonb,text,text,bigint,integer,integer,boolean)
  IS 'M12.2B: service-role-only reservation after authenticated AAL2, source scope, settings, and output validation.';


