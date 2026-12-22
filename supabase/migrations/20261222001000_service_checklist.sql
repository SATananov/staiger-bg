BEGIN;
ALTER TABLE private.adm_service_orders ADD COLUMN checklist jsonb NOT NULL DEFAULT '[]'::jsonb
 CHECK(jsonb_typeof(checklist)='array');
ALTER FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) RENAME TO admin_service_workspace_fleet;
REVOKE ALL ON FUNCTION public.admin_service_workspace_fleet(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_service_workspace(p_action text,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE
 catalog jsonb := '{"oil_level": "Проверка на нивото на двигателя", "oil_change": "Смяна на двигателно масло", "oil_filter": "Смяна на маслен филтър", "air_filter": "Проверка / смяна на въздушен филтър", "fuel_filter": "Проверка / смяна на горивен филтър", "hydraulic_level": "Проверка на хидравличното масло", "hydraulic_system": "Проверка на хидравличната система", "hydraulic_oil": "Смяна на хидравлично масло", "hydraulic_filter": "Смяна на хидравличен филтър", "leaks": "Проверка за течове", "cooling": "Проверка на охладителната система", "battery": "Проверка на акумулатора и зареждането", "electrical": "Проверка на електрическата система", "lubrication": "Гресиране на точките за смазване", "brakes": "Проверка на спирачките", "tires_tracks": "Проверка на гуми / вериги", "controls": "Проверка на управление и аварийно спиране", "structure": "Оглед на конструкцията и закрепванията", "safety": "Проверка на защитите и сигнализацията", "functional": "Функционална проба", "cleaning": "Почистване и финален оглед"}'::jsonb;
 d jsonb:=coalesce(p_data,'{}'::jsonb); items jsonb; item jsonb; cleaned jsonb:='[]'::jsonb;
 k text; label_value text; dt text; note_value text; result jsonb; o private.adm_service_orders%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action IN ('create','save') AND d ? 'checklist' THEN
  items:=d->'checklist';
  IF jsonb_typeof(items)<>'array' OR jsonb_array_length(items)>50 THEN
   RAISE EXCEPTION 'Invalid checklist' USING ERRCODE='22023'; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(items) LOOP
   k:=item->>'key'; dt:=coalesce(item->>'date',''); note_value:=coalesce(item->>'note','');
   IF jsonb_typeof(item)<>'object' OR k IS NULL OR (k<>'custom' AND NOT catalog ? k)
    OR jsonb_typeof(item->'done') IS DISTINCT FROM 'boolean' OR length(note_value)>500 THEN
    RAISE EXCEPTION 'Invalid checklist item' USING ERRCODE='22023'; END IF;
   label_value:=CASE WHEN k='custom' THEN btrim(item->>'label') ELSE catalog->>k END;
   IF coalesce(length(label_value),0) NOT BETWEEN 1 AND 160 THEN
    RAISE EXCEPTION 'Invalid label' USING ERRCODE='22023'; END IF;
   IF dt<>'' THEN
    IF dt !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN RAISE EXCEPTION 'Invalid date' USING ERRCODE='22023'; END IF;
    PERFORM dt::date;
   END IF;
   IF (item->>'done')::boolean AND dt='' THEN RAISE EXCEPTION 'Completion date required' USING ERRCODE='22023'; END IF;
   IF k<>'custom' AND EXISTS(SELECT 1 FROM jsonb_array_elements(cleaned) x WHERE x->>'key'=k) THEN
    RAISE EXCEPTION 'Duplicate activity' USING ERRCODE='22023'; END IF;
   cleaned:=cleaned||jsonb_build_array(jsonb_build_object('key',k,'label',label_value,'done',(item->>'done')::boolean,'date',dt,'note',note_value));
  END LOOP;
  d:=d-'checklist';
 END IF;
 IF p_action='complete' THEN
  SELECT * INTO o FROM private.adm_service_orders WHERE id=p_id FOR UPDATE;
  IF FOUND AND EXISTS(SELECT 1 FROM jsonb_array_elements(o.checklist) x WHERE x->>'done'<>'true' OR coalesce(x->>'date','')='') THEN
   RAISE EXCEPTION 'Checklist incomplete' USING ERRCODE='23514'; END IF;
 END IF;
 result:=public.admin_service_workspace_fleet(p_action,p_id,p_version,d);
 IF p_action IN ('create','save') AND p_data ? 'checklist' THEN
  UPDATE private.adm_service_orders SET checklist=cleaned WHERE id=(result->>'id')::uuid RETURNING * INTO o;
  RETURN to_jsonb(o);
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
