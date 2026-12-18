-- Private customer quotations. One machine per quotation in this first version.
BEGIN;
DO $$ BEGIN
 IF to_regclass('private.adm_v40_customers') IS NULL OR to_regclass('private.adm_v32_company_settings') IS NULL THEN
  RAISE EXCEPTION 'Customer and company settings migrations required';
 END IF;
END $$;
CREATE TABLE private.adm_client_quotes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 customer_id uuid NOT NULL,
 listing_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','final')),
 version integer NOT NULL DEFAULT 1 CHECK(version>0),
 snapshot jsonb NOT NULL,
 terms jsonb NOT NULL,
 created_by uuid NOT NULL, updated_by uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 finalized_at timestamptz
);
CREATE INDEX adm_client_quotes_customer ON private.adm_client_quotes(customer_id);
ALTER TABLE private.adm_client_quotes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.adm_client_quotes FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SEQUENCE private.adm_client_quotes_number_seq FROM PUBLIC,anon,authenticated,service_role;

-- Customer deletion removes all local quotation snapshots for that customer.
-- The customer delete RPC already requires owner + MFA and explicit confirmation.
CREATE FUNCTION private.adm_quote_customer_cleanup() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 DELETE FROM private.adm_client_quotes WHERE customer_id=OLD.id;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION private.adm_quote_customer_cleanup() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER adm_quote_customer_cleanup BEFORE DELETE ON private.adm_v40_customers
 FOR EACH ROW EXECUTE FUNCTION private.adm_quote_customer_cleanup();

CREATE FUNCTION public.admin_client_quote(p_action text,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE q private.adm_client_quotes%ROWTYPE; c private.adm_v40_customers%ROWTYPE;
 l public.listings%ROWTYPE; m public.machines%ROWTYPE; company jsonb; title text; lang text;
 terms jsonb; qty numeric; rate numeric; transport numeric; tax numeric; currency text; valid_date date;
BEGIN
 IF NOT private.adm_v40_customer_allowed() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR p_action NOT IN ('list','read','create','save','finalize') THEN
   RAISE EXCEPTION 'Invalid action' USING ERRCODE='22023';
 END IF;
 IF p_action='list' THEN
   RETURN coalesce((SELECT jsonb_agg(x ORDER BY x->>'number' DESC) FROM (
     SELECT jsonb_build_object('id',id,'number',lpad(number::text,greatest(6,length(number::text)),'0'),
       'state',state,'customer',snapshot->'customer'->>'name','updated_at',updated_at) x
     FROM private.adm_client_quotes ORDER BY number DESC LIMIT 100
   ) s),'[]'::jsonb);
 END IF;
 IF p_action='create' THEN
   -- Lock the customer against deletion while taking a snapshot.
   SELECT * INTO c FROM private.adm_v40_customers WHERE id=(p_data->>'customer_id')::uuid AND NOT archived FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Customer unavailable' USING ERRCODE='22023'; END IF;
   SELECT * INTO l FROM public.listings WHERE id=(p_data->>'listing_id')::uuid AND deleted_at IS NULL
      AND publication_status='published' AND review_status='approved';
   IF NOT FOUND THEN RAISE EXCEPTION 'Offer unavailable' USING ERRCODE='22023'; END IF;
   SELECT * INTO m FROM public.machines WHERE id=l.machine_id AND deleted_at IS NULL;
   IF NOT FOUND THEN RAISE EXCEPTION 'Machine unavailable' USING ERRCODE='22023'; END IF;
   lang:=p_data->>'language';
   IF lang IS NULL OR lang NOT IN ('bg-BG','en-GB','el-GR','sr-Latn-RS') THEN
     RAISE EXCEPTION 'Invalid language' USING ERRCODE='22023'; END IF;
   SELECT t.title INTO title FROM public.listing_translations t WHERE t.listing_id=l.id
     AND t.locale::text IN (lang,'bg-BG') AND t.publication_status='published' AND t.review_status='approved'
     ORDER BY (t.locale::text=lang) DESC LIMIT 1;
   SELECT jsonb_build_object('name',company_name,'address',office_address,'email',office_email,'phone',office_phone,
     'eik',eik,'vat',vat_number,'logo',logo_base64) INTO company FROM private.adm_v32_company_settings WHERE singleton;
   IF company IS NULL THEN RAISE EXCEPTION 'Company settings required' USING ERRCODE='55000'; END IF;
   INSERT INTO private.adm_client_quotes(customer_id,listing_id,snapshot,terms,created_by,updated_by)
   VALUES(c.id,l.id,jsonb_build_object(
     'customer',jsonb_build_object('name',coalesce(nullif(c.localized_names->>CASE lang WHEN 'bg-BG' THEN 'bg' WHEN 'en-GB' THEN 'en' WHEN 'el-GR' THEN 'el' ELSE 'sr' END,''),c.name),'legal_name',c.name,'country',c.country,'address',c.address,'city',c.city,
       'postal_code',c.postal_code,'registration',c.registration,'vat',c.vat,'email',c.email),
     'company',company,'machine',jsonb_build_object('title',coalesce(title,m.model,l.listing_code),
       'code',l.listing_code,'kind',l.kind::text),'language',lang),
     jsonb_build_object('quantity','1','rate',CASE WHEN l.vat_included IS FALSE THEN coalesce(l.amount::text,'') ELSE '' END,'currency',coalesce(btrim(l.currency),''),
       'unit',coalesce(l.price_unit,''),'transport','0','vat','','valid_until',(current_date+14)::text,'notes',''),
      auth.uid(),auth.uid()) RETURNING * INTO q;
 ELSE
   SELECT * INTO q FROM private.adm_client_quotes WHERE id=p_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Quotation unavailable' USING ERRCODE='P0002'; END IF;
   IF p_action<>'read' THEN
     IF q.state<>'draft' OR p_version IS NULL OR q.version<>p_version THEN
       RAISE EXCEPTION 'Quotation changed' USING ERRCODE='40001'; END IF;
     IF p_action='save' THEN
       terms:=p_data;
       IF jsonb_typeof(terms) IS DISTINCT FROM 'object' OR
          coalesce(terms->>'quantity','') !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$' OR
          coalesce(terms->>'rate','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' OR
          coalesce(terms->>'transport','') !~ '^[0-9]{1,10}(\.[0-9]{1,2})?$' OR
          coalesce(terms->>'vat','') !~ '^([0-9]{1,10}(\.[0-9]{1,2})?)?$' OR
          coalesce(terms->>'currency','') !~ '^[A-Z]{3}$' OR
          length(coalesce(terms->>'unit',''))>80 OR length(coalesce(terms->>'notes',''))>4000 OR
          coalesce(terms->>'valid_until','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
         RAISE EXCEPTION 'Invalid quotation values' USING ERRCODE='22023'; END IF;
       qty:=(terms->>'quantity')::numeric; rate:=(terms->>'rate')::numeric;
       transport:=(terms->>'transport')::numeric; tax:=nullif(terms->>'vat','')::numeric;
       valid_date:=(terms->>'valid_until')::date;
       IF qty<=0 OR valid_date<current_date THEN RAISE EXCEPTION 'Invalid quantity or validity' USING ERRCODE='22023'; END IF;
       terms:=jsonb_build_object('quantity',qty::text,'rate',rate::text,'currency',terms->>'currency',
         'unit',coalesce(terms->>'unit',''),'transport',transport::text,'vat',coalesce(tax::text,''),
         'valid_until',valid_date::text,'notes',coalesce(terms->>'notes',''),
         'net',round(qty*rate+transport,2)::text,'total',CASE WHEN tax IS NULL THEN NULL ELSE round(qty*rate+transport+tax,2)::text END);
       UPDATE private.adm_client_quotes SET terms=terms,version=version+1,updated_by=auth.uid(),updated_at=now() WHERE id=q.id RETURNING * INTO q;
     ELSE
       IF NOT (q.terms ? 'net') OR (q.terms->>'valid_until')::date<current_date THEN RAISE EXCEPTION 'Save complete terms first' USING ERRCODE='55000'; END IF;
       UPDATE private.adm_client_quotes SET state='final',version=version+1,updated_by=auth.uid(),updated_at=now(),
         finalized_at=now() WHERE id=q.id RETURNING * INTO q;
     END IF;
   END IF;
 END IF;
 RETURN jsonb_build_object('id',q.id,'number',lpad(q.number::text,greatest(6,length(q.number::text)),'0'),
   'state',q.state,'version',q.version,'snapshot',q.snapshot,'terms',q.terms,'created_at',q.created_at);
END $$;
REVOKE ALL ON FUNCTION public.admin_client_quote(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_client_quote(text,uuid,integer,jsonb) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
