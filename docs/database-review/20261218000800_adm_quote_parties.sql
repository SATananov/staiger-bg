-- Populate missing party details on existing drafts only.
BEGIN;
WITH defaults AS (
 SELECT q.id,
   coalesce(nullif(btrim(p.display_name),''),u.email::text,'') AS preparer,
   coalesce((SELECT representative FROM private.adm_v32_company_settings WHERE singleton),'') AS lessor,
   coalesce(CASE WHEN c.kind='person' THEN c.name ELSE c.representative END,'') AS lessee
 FROM private.adm_client_quotes q
 LEFT JOIN private.profiles p ON p.user_id=q.created_by
 LEFT JOIN auth.users u ON u.id=q.created_by
 LEFT JOIN private.adm_v40_customers c ON c.id=q.customer_id
 WHERE q.state='draft'
)
UPDATE private.adm_client_quotes q SET
 snapshot=q.snapshot||jsonb_build_object(
   'prepared_name',coalesce(nullif(q.snapshot->>'prepared_name',''),d.preparer),
   'lessor_representative',coalesce(nullif(q.snapshot->>'lessor_representative',''),d.lessor),
   'lessee_representative',coalesce(nullif(q.snapshot->>'lessee_representative',''),d.lessee)),
 terms=q.terms||jsonb_build_object(
   'prepared_name',coalesce(nullif(q.terms->>'prepared_name',''),nullif(q.snapshot->>'prepared_name',''),d.preparer),
   'lessor_signer',coalesce(nullif(q.terms->>'lessor_signer',''),nullif(q.snapshot->>'lessor_representative',''),d.lessor),
   'lessee_signer',coalesce(nullif(q.terms->>'lessee_signer',''),nullif(q.snapshot->>'lessee_representative',''),d.lessee)),
 version=q.version+1,updated_at=now()
FROM defaults d WHERE q.id=d.id;
CREATE OR REPLACE FUNCTION public.admin_client_quote_rental(p_action text,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb; q private.adm_client_quotes%ROWTYPE; extra jsonb; v_period text;
 v_start text; v_end text; v_hours text; v_deposit text; v_operator text;
 v_lessor text; v_lessee text; v_preparer text; v_rental boolean; v_name text;
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('list','read','create','save','finalize') THEN
   RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023'; END IF;
 IF p_action='create' THEN
   result:=public.admin_client_quote('create',NULL,NULL,p_data);
   SELECT * INTO q FROM private.adm_client_quotes WHERE id=(result->>'id')::uuid FOR UPDATE;
   SELECT nullif(btrim(display_name),'') INTO v_name FROM private.profiles WHERE user_id=q.created_by;
   UPDATE private.adm_client_quotes SET
    snapshot=snapshot||jsonb_build_object('prepared_name',coalesce(v_name,auth.jwt()->>'email',''),
      'lessor_representative',coalesce((SELECT representative FROM private.adm_v32_company_settings WHERE singleton),''),
      'lessee_representative',coalesce((SELECT CASE WHEN kind='person' THEN name ELSE representative END
        FROM private.adm_v40_customers WHERE id=q.customer_id),'')),
    terms=terms||jsonb_build_object('prepared_name',coalesce(v_name,auth.jwt()->>'email',''),
      'lessor_signer',coalesce((SELECT representative FROM private.adm_v32_company_settings WHERE singleton),''),
      'lessee_signer',coalesce((SELECT CASE WHEN kind='person' THEN name ELSE representative END
        FROM private.adm_v40_customers WHERE id=q.customer_id),''),
      'period','','start','','end','','included_hours','','deposit','','operator','by_agreement')
    WHERE id=q.id;
   RETURN public.admin_client_quote('read',q.id,NULL,NULL);
 END IF;
 IF p_action IN ('list','read') THEN RETURN public.admin_client_quote(p_action,p_id,p_version,p_data); END IF;
 SELECT * INTO q FROM private.adm_client_quotes WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR q.state<>'draft' OR p_version IS NULL OR q.version<>p_version THEN
   RAISE EXCEPTION 'Quotation changed' USING ERRCODE='40001'; END IF;
 v_rental:=q.snapshot->'machine'->>'kind'='rental';
 IF p_action='save' THEN
   v_lessor:=btrim(coalesce(p_data->>'lessor_signer',''));
   v_lessee:=btrim(coalesce(p_data->>'lessee_signer',''));
   v_preparer:=btrim(coalesce(p_data->>'prepared_name',''));
   v_period:=coalesce(p_data->>'period',''); v_start:=coalesce(p_data->>'start',''); v_end:=coalesce(p_data->>'end','');
   v_hours:=coalesce(p_data->>'included_hours',''); v_deposit:=coalesce(p_data->>'deposit','');
   v_operator:=coalesce(p_data->>'operator','by_agreement');
   IF length(v_lessor)>160 OR length(v_lessee)>160 OR length(v_preparer)>160 OR
      concat(v_lessor,v_lessee,v_preparer) ~ '[[:cntrl:]]' OR
      v_period NOT IN ('','hour','half_shift','day','week','month','custom') OR
      v_operator NOT IN ('included','without','by_agreement') OR
      v_hours !~ '^([0-9]{1,5}(\.[0-9]{1,2})?)?$' OR
      v_deposit !~ '^([0-9]{1,10}(\.[0-9]{1,2})?)?$' OR
      (v_start<>'' AND v_start !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$') OR
      (v_end<>'' AND v_end !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$') THEN
     RAISE EXCEPTION 'Invalid rental terms' USING ERRCODE='22023'; END IF;
   IF v_start<>'' THEN PERFORM v_start::timestamp; END IF;
   IF v_end<>'' THEN PERFORM v_end::timestamp; END IF;
   IF v_start<>'' AND v_end<>'' AND v_end::timestamp<=v_start::timestamp THEN
     RAISE EXCEPTION 'Invalid rental interval' USING ERRCODE='22023'; END IF;
   IF v_rental AND v_period<>'' THEN p_data:=jsonb_set(p_data,'{unit}',to_jsonb(v_period)); END IF;
   result:=public.admin_client_quote('save',p_id,p_version,p_data);
   extra:=jsonb_build_object('lessor_signer',v_lessor,'lessee_signer',v_lessee,'prepared_name',v_preparer,
     'period',v_period,'start',v_start,'end',v_end,'included_hours',v_hours,'deposit',v_deposit,'operator',v_operator);
   UPDATE private.adm_client_quotes SET terms=terms||extra WHERE id=p_id;
   RETURN public.admin_client_quote('read',p_id,NULL,NULL);
 END IF;
 IF coalesce(q.terms->>'prepared_name','')='' THEN
   RAISE EXCEPTION 'Preparer name required' USING ERRCODE='22023'; END IF;
 IF v_rental AND (coalesce(q.terms->>'period','')='' OR coalesce(q.terms->>'start','')='' OR coalesce(q.terms->>'end','')='') THEN
   RAISE EXCEPTION 'Rental period and dates required' USING ERRCODE='22023'; END IF;
 RETURN public.admin_client_quote('finalize',p_id,p_version,NULL);
END $$;
REVOKE ALL ON FUNCTION public.admin_client_quote_rental(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_client_quote_rental(text,uuid,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
