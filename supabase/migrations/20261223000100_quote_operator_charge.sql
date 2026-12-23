BEGIN;
CREATE OR REPLACE FUNCTION public.admin_client_quote_rental(p_action text,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE result jsonb; q private.adm_client_quotes%ROWTYPE; extra jsonb; v_period text;
 v_start text; v_end text; v_hours text; v_deposit text; v_operator text;
 v_op_unit text; v_op_rate numeric; v_op_qty numeric; v_op_total numeric:=0;
 v_lessor text; v_lessee text; v_preparer text; v_rental boolean; v_name text; v_mode text; v_tax_rate numeric; v_base numeric; v_seconds numeric; v_units numeric;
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
      v_operator NOT IN ('included','without','separate','by_agreement') OR
      v_hours !~ '^([0-9]{1,5}(\.[0-9]{1,2})?)?$' OR
      v_deposit !~ '^([0-9]{1,10}(\.[0-9]{1,2})?)?$' OR
      (v_start<>'' AND v_start !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$') OR
      (v_end<>'' AND v_end !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$') THEN
     RAISE EXCEPTION 'Invalid rental terms' USING ERRCODE='22023'; END IF;
   IF v_start<>'' THEN PERFORM v_start::timestamp; END IF;
   IF v_end<>'' THEN PERFORM v_end::timestamp; END IF;
   IF v_start<>'' AND v_end<>'' AND nullif(v_end,'')::timestamp<=nullif(v_start,'')::timestamp THEN
     RAISE EXCEPTION 'Invalid rental interval' USING ERRCODE='22023'; END IF;
   IF v_rental AND v_period<>'' THEN p_data:=jsonb_set(p_data,'{unit}',to_jsonb(v_period)); END IF;
   IF v_rental AND v_period IN ('hour','day') AND v_start<>'' AND v_end<>'' THEN
     v_seconds:=extract(epoch FROM (v_end::timestamp-v_start::timestamp));
     IF v_seconds<=0 THEN RAISE EXCEPTION 'Invalid rental interval' USING ERRCODE='22023'; END IF;
     v_units:=ceil(v_seconds / CASE WHEN v_period='hour' THEN 3600 ELSE 86400 END);
     IF v_units>999999 THEN RAISE EXCEPTION 'Rental duration too large' USING ERRCODE='22023'; END IF;
     p_data:=jsonb_set(p_data,'{quantity}',to_jsonb(v_units::text));
   END IF;
   v_mode:=coalesce(p_data->>'tax_mode','unconfirmed');
   IF v_mode NOT IN ('unconfirmed','bg_standard','reverse_charge','exempt','zero','custom') THEN
     RAISE EXCEPTION 'Invalid tax treatment' USING ERRCODE='22023'; END IF;
   IF v_mode='custom' THEN
     IF coalesce(p_data->>'tax_rate','') !~ '^([0-9]{1,2}|100)(\.[0-9]{1,2})?$' THEN
       RAISE EXCEPTION 'Invalid tax rate' USING ERRCODE='22023'; END IF;
     v_tax_rate:=(p_data->>'tax_rate')::numeric;
     IF v_tax_rate>100 THEN RAISE EXCEPTION 'Invalid tax rate' USING ERRCODE='22023'; END IF;
   ELSIF v_mode='bg_standard' THEN v_tax_rate:=20;
   ELSIF v_mode='unconfirmed' THEN v_tax_rate:=NULL;
   ELSE v_tax_rate:=0; END IF;
   -- Validate and calculate totals before the single atomic update.
   IF coalesce(p_data->>'quantity','') !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' OR
      coalesce(p_data->>'rate','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' OR
      coalesce(p_data->>'transport','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' THEN
     RAISE EXCEPTION 'Invalid price' USING ERRCODE='22023'; END IF;
   IF v_rental AND v_operator='separate' THEN
     v_op_unit:=coalesce(p_data->>'operator_unit','');
     IF v_op_unit NOT IN ('hour','day','fixed') OR
        coalesce(p_data->>'operator_rate','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' OR
        coalesce(p_data->>'operator_quantity','') !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' THEN
       RAISE EXCEPTION 'Invalid operator charge' USING ERRCODE='22023'; END IF;
     v_op_rate:=(p_data->>'operator_rate')::numeric;
     v_op_qty:=(p_data->>'operator_quantity')::numeric;
     IF v_op_qty<=0 OR (v_op_unit='fixed' AND v_op_qty<>1) THEN
       RAISE EXCEPTION 'Invalid operator quantity' USING ERRCODE='22023'; END IF;
     v_op_total:=round(v_op_rate*v_op_qty,2);
   END IF;
   v_base:=round((p_data->>'quantity')::numeric*(p_data->>'rate')::numeric,2)+(p_data->>'transport')::numeric+v_op_total;
   p_data:=jsonb_set(p_data,'{vat}',to_jsonb(coalesce(round(v_base*v_tax_rate/100,2)::text,'')));
   IF (p_data->>'quantity')::numeric<=0 OR coalesce(p_data->>'currency','') !~ '^[A-Z]{3}$' OR
      coalesce(p_data->>'valid_until','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR
      length(coalesce(p_data->>'notes',''))>4000 THEN
     RAISE EXCEPTION 'Invalid quotation values' USING ERRCODE='22023'; END IF;
   IF (p_data->>'valid_until')::date<current_date THEN
     RAISE EXCEPTION 'Expired validity' USING ERRCODE='22023'; END IF;
   extra:=jsonb_build_object('lessor_signer',v_lessor,'lessee_signer',v_lessee,'prepared_name',v_preparer,
     'period',v_period,'start',v_start,'end',v_end,'included_hours',v_hours,'deposit',v_deposit,'operator',v_operator,
     'tax_mode',v_mode,'tax_rate',coalesce(v_tax_rate::text,''))||
     CASE WHEN v_rental AND v_operator='separate' THEN jsonb_build_object(
       'operator_unit',v_op_unit,'operator_rate',v_op_rate::text,
       'operator_quantity',v_op_qty::text,'operator_total',v_op_total::text)
     ELSE '{}'::jsonb END;
   UPDATE private.adm_client_quotes AS target SET
    terms=jsonb_build_object(
      'quantity',((p_data->>'quantity')::numeric)::text,'rate',((p_data->>'rate')::numeric)::text,
      'currency',p_data->>'currency','unit',coalesce(p_data->>'unit',''),
      'transport',((p_data->>'transport')::numeric)::text,'vat',coalesce((round(v_base*v_tax_rate/100,2))::text,''),
      'valid_until',p_data->>'valid_until','notes',coalesce(p_data->>'notes',''),
      'net',round(v_base,2)::text,'total',CASE WHEN v_tax_rate IS NULL THEN NULL ELSE round(v_base+round(v_base*v_tax_rate/100,2),2)::text END
    )||extra,version=target.version+1,updated_by=auth.uid(),updated_at=now()
    WHERE target.id=p_id;
   RETURN public.admin_client_quote('read',p_id,NULL,NULL);
 END IF;
 IF coalesce(q.terms->>'tax_mode','unconfirmed')='unconfirmed' THEN
   RAISE EXCEPTION 'Confirm tax treatment before finalizing' USING ERRCODE='22023'; END IF;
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
