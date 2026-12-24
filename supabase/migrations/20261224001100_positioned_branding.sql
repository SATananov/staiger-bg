BEGIN;
CREATE FUNCTION public.phase124_reserve_positioned_branded_variant(
  p_actor_id uuid,p_actor_aal text,p_machine_id uuid,p_source_id uuid,p_source_sha256 text,
  p_branding_key text,p_settings jsonb,p_output_sha256 text,p_byte_size bigint,
  p_width integer,p_height integer,p_confirm_unclassified boolean,p_position jsonb
) RETURNS TABLE(asset_id uuid,operation_token uuid,storage_bucket text,storage_key text,
  processing_status text,sha256 text,was_existing boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,private,auth AS $$
DECLARE r record; px numeric; py numeric;
BEGIN
  IF COALESCE(auth.jwt()->>'role','')<>'service_role' THEN
    RAISE EXCEPTION 'server operation required' USING ERRCODE='42501'; END IF;
  IF p_position IS NULL OR jsonb_typeof(p_position) IS DISTINCT FROM 'object'
    OR jsonb_typeof(p_position->'x') IS DISTINCT FROM 'number'
    OR jsonb_typeof(p_position->'y') IS DISTINCT FROM 'number'
    OR (SELECT count(*) FROM jsonb_object_keys(p_position))<>2 THEN
    RAISE EXCEPTION 'invalid position' USING ERRCODE='22023'; END IF;
  px:=(p_position->>'x')::numeric; py:=(p_position->>'y')::numeric;
  IF px NOT BETWEEN 0 AND 100 OR py NOT BETWEEN 0 AND 100 OR trunc(px)<>px OR trunc(py)<>py THEN
    RAISE EXCEPTION 'invalid position' USING ERRCODE='22023'; END IF;
  SELECT * INTO r FROM public.phase121_reserve_branded_variant(
    p_actor_id,p_actor_aal,p_machine_id,p_source_id,p_source_sha256,p_branding_key,p_settings,
    p_output_sha256,p_byte_size,p_width,p_height,p_confirm_unclassified);
  IF NOT FOUND THEN RAISE EXCEPTION 'reservation unavailable' USING ERRCODE='55000'; END IF;
  IF r.was_existing THEN
    IF NOT EXISTS(SELECT 1 FROM public.media_assets a WHERE a.id=r.asset_id
      AND a.source_provenance->'settings'->>'logo_x_percent'=px::text
      AND a.source_provenance->'settings'->>'logo_y_percent'=py::text) THEN
      RAISE EXCEPTION 'position does not match stored variant' USING ERRCODE='23514'; END IF;
  ELSE
    UPDATE public.media_assets a SET source_provenance=jsonb_set(a.source_provenance || jsonb_build_object('engine','staiger-branding-v2'),'{settings}',
      COALESCE(a.source_provenance->'settings','{}'::jsonb)||jsonb_build_object('logo_x_percent',px,'logo_y_percent',py)),
      updated_at=now() WHERE a.id=r.asset_id;
  END IF;
  RETURN QUERY SELECT r.asset_id,r.operation_token,r.storage_bucket,r.storage_key,r.processing_status,r.sha256,r.was_existing;
END $$;
REVOKE ALL ON FUNCTION public.phase124_reserve_positioned_branded_variant(uuid,text,uuid,uuid,text,text,jsonb,text,bigint,integer,integer,boolean,jsonb)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase124_reserve_positioned_branded_variant(uuid,text,uuid,uuid,text,text,jsonb,text,bigint,integer,integer,boolean,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
