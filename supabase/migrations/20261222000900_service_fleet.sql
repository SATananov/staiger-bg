BEGIN;
ALTER TABLE private.adm_service_orders ALTER COLUMN customer_id DROP NOT NULL;
ALTER TABLE private.adm_service_orders
 ADD COLUMN ownership text NOT NULL DEFAULT 'customer' CHECK(ownership IN ('internal','customer')),
 ADD COLUMN return_reservation_id uuid UNIQUE REFERENCES public.rental_reservations(id),
 ADD COLUMN calendar_event_id uuid UNIQUE REFERENCES private.machine_calendar_events(id),
 ADD COLUMN ready_confirmed_by uuid,
 ADD COLUMN ready_confirmed_at timestamptz,
 ADD CONSTRAINT service_ownership_check CHECK(
  (ownership='internal' AND customer_id IS NULL AND listing_id IS NOT NULL)
  OR (ownership='customer' AND customer_id IS NOT NULL)
 );
ALTER FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) RENAME TO admin_service_workspace_legacy;
REVOKE ALL ON FUNCTION public.admin_service_workspace_legacy(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.admin_service_workspace(p_action text,p_id uuid,p_version integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE o private.adm_service_orders%ROWTYPE; l record; d jsonb:=coalesce(p_data,'{}'::jsonb);
 lid uuid; m text; result jsonb;
BEGIN
 IF auth.uid() IS NULL OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR private.adm_v40_customer_allowed() IS NOT TRUE THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='create' AND d->>'ownership'='internal' THEN
  m:=d->>'mode'; lid:=nullif(d->>'listing_id','')::uuid;
  IF m IS NULL OR m NOT IN ('workshop','mobile') OR coalesce(length(btrim(d->>'symptoms')),0) NOT BETWEEN 1 AND 4000 THEN
   RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023'; END IF;
  SELECT l0.listing_code,coalesce(nullif(btrim(mach.model),''),l0.listing_code) AS model INTO l
  FROM public.listings l0 JOIN public.machines mach ON mach.id=l0.machine_id
  WHERE l0.id=lid AND l0.kind='rental' AND l0.deleted_at IS NULL
   AND l0.publication_status='published' AND l0.review_status='approved';
  IF NOT FOUND THEN RAISE EXCEPTION 'Fleet machine unavailable' USING ERRCODE='22023'; END IF;
  INSERT INTO private.adm_service_orders(mode,ownership,customer_id,listing_id,customer_name,machine_name,machine_code,details,created_by)
  VALUES(m,'internal',NULL,lid,'STAIGER BG · Собствена машина',l.model,l.listing_code,
   jsonb_build_object('category','inspection','location','','planned_start','','planned_end','','actual_start','','actual_end','',
   'symptoms',btrim(d->>'symptoms'),'diagnosis','','work','','parts','','notes','','contact',''),auth.uid())
  RETURNING * INTO o;
  INSERT INTO private.adm_service_events(order_id,action,actor) VALUES(o.id,'create',auth.uid());
  RETURN to_jsonb(o);
 END IF;
 IF p_action IN ('complete','cancel') THEN
  SELECT * INTO o FROM private.adm_service_orders WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found' USING ERRCODE='P0002'; END IF;
  IF p_action='cancel' AND o.return_reservation_id IS NOT NULL THEN
   RAISE EXCEPTION 'Return inspection cannot be cancelled' USING ERRCODE='23514'; END IF;
  IF p_action='complete' AND o.ownership='internal' AND d->>'ready' IS DISTINCT FROM 'true' THEN
   RAISE EXCEPTION 'Technical readiness confirmation required' USING ERRCODE='23514'; END IF;
 END IF;
 result:=public.admin_service_workspace_legacy(p_action,p_id,p_version,d);
 IF p_action='complete' AND o.ownership='internal' THEN
  UPDATE private.adm_service_orders SET ready_confirmed_by=auth.uid(),ready_confirmed_at=now() WHERE id=p_id RETURNING * INTO o;
  IF o.calendar_event_id IS NOT NULL THEN
   UPDATE private.machine_calendar_events SET status='closed',updated_at=now() WHERE id=o.calendar_event_id;
  END IF;
  RETURN to_jsonb(o);
 END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_service_workspace(text,uuid,integer,jsonb) TO authenticated;

CREATE FUNCTION private.service_after_rental_return() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public,auth AS $$
DECLARE l record; actor_id uuid; event_id uuid; order_id uuid;
BEGIN
 IF NEW.state<>'completed' OR OLD.state='completed' OR NEW.actual_return_at IS NULL THEN RETURN NEW; END IF;
 SELECT x.machine_id,x.listing_code,coalesce(nullif(btrim(m.model),''),x.listing_code) AS model INTO l
 FROM public.listings x JOIN public.machines m ON m.id=x.machine_id WHERE x.id=NEW.listing_id AND x.kind='rental';
 IF NOT FOUND THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM private.adm_service_orders WHERE return_reservation_id=NEW.id) THEN RETURN NEW; END IF;
 actor_id:=coalesce(auth.uid(),NEW.created_by);
 IF actor_id IS NULL THEN RAISE EXCEPTION 'Return requires an identified actor' USING ERRCODE='23514'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(l.machine_id::text,0));
 INSERT INTO private.machine_calendar_events(machine_id,listing_id,status,starts_on,created_by)
 VALUES(l.machine_id,NEW.listing_id,'repair',(NEW.actual_return_at AT TIME ZONE 'Europe/Sofia')::date,actor_id)
 RETURNING id INTO event_id;
 INSERT INTO private.adm_service_orders(mode,ownership,listing_id,customer_name,machine_name,machine_code,
  details,created_by,return_reservation_id,calendar_event_id)
 VALUES('workshop','internal',NEW.listing_id,'STAIGER BG · Собствена машина',l.model,l.listing_code,
  jsonb_build_object('category','inspection','location','','planned_start','','planned_end','','actual_start','','actual_end','',
   'symptoms','Технически преглед след връщане от наем','diagnosis','','work','','parts','','notes','','contact',''),
   actor_id,NEW.id,event_id) RETURNING id INTO order_id;
 INSERT INTO private.adm_service_events(order_id,action,actor) VALUES(order_id,'create',actor_id);
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.service_after_rental_return() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER service_after_rental_return AFTER UPDATE OF state,actual_return_at ON public.rental_reservations
 FOR EACH ROW EXECUTE FUNCTION private.service_after_rental_return();

CREATE FUNCTION private.protect_service_calendar_hold() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM private.adm_service_orders s WHERE s.calendar_event_id=OLD.id
  AND s.state NOT IN ('completed','cancelled')) THEN
  RAISE EXCEPTION 'Complete the service order to release this hold' USING ERRCODE='23514';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_service_calendar_hold BEFORE UPDATE OR DELETE ON private.machine_calendar_events
 FOR EACH ROW EXECUTE FUNCTION private.protect_service_calendar_hold();
CREATE FUNCTION private.check_rental_service_hold() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,private,public AS $$
DECLARE mid uuid;
BEGIN
 IF NEW.state NOT IN ('confirmed','active') THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.state=OLD.state AND NEW.listing_id=OLD.listing_id AND NEW.rental_period=OLD.rental_period THEN RETURN NEW; END IF;
 END IF;
 SELECT machine_id INTO mid FROM public.listings WHERE id=NEW.listing_id;
 PERFORM pg_advisory_xact_lock(hashtextextended(mid::text,0));
 IF EXISTS(SELECT 1 FROM private.adm_service_orders s
  JOIN private.machine_calendar_events e ON e.id=s.calendar_event_id
  WHERE e.machine_id=mid AND s.state NOT IN ('completed','cancelled')
   AND upper(NEW.rental_period)>e.starts_on) THEN
  RAISE EXCEPTION 'Machine awaits technical inspection' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_rental_service_hold BEFORE INSERT OR UPDATE OF state,listing_id,rental_period ON public.rental_reservations
 FOR EACH ROW EXECUTE FUNCTION private.check_rental_service_hold();
CREATE OR REPLACE FUNCTION public.public_machine_calendar() RETURNS TABLE(listing_id uuid,status text,ends_on date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,private AS $$
 WITH today AS (SELECT (now() AT TIME ZONE 'Europe/Sofia')::date AS d),
 raw AS (
 SELECT e.machine_id,e.status,e.starts_on,e.ends_on,CASE WHEN EXISTS(SELECT 1 FROM private.adm_service_orders s WHERE s.calendar_event_id=e.id AND s.state NOT IN ('completed','cancelled')) THEN -1 ELSE 1 END AS priority
 FROM private.machine_calendar_events e,today
 WHERE e.status IN ('reserved','rented','repair','sold','available') AND e.starts_on<=today.d
 UNION ALL
 SELECT l.machine_id,CASE WHEN r.state='active' THEN 'rented' ELSE 'reserved' END,
 lower(r.rental_period),coalesce(r.expected_return_date,upper(r.rental_period)-1),2
 FROM public.rental_reservations r JOIN public.listings l ON l.id=r.listing_id,today
 WHERE r.state IN ('confirmed','active') AND lower(r.rental_period)<=today.d AND l.deleted_at IS NULL
 UNION ALL
 SELECT m.machine_id,'repair',(m.starts_at AT TIME ZONE 'Europe/Sofia')::date,
 (m.ends_at AT TIME ZONE 'Europe/Sofia')::date,2
 FROM public.maintenance_events m,today WHERE NOT EXISTS(SELECT 1 FROM private.calendar_completions c WHERE c.source='maintenance' AND c.entry_id=m.id) AND (m.starts_at AT TIME ZONE 'Europe/Sofia')::date<=today.d
 UNION ALL
 SELECT l.machine_id,'sold',(s.sold_at AT TIME ZONE 'Europe/Sofia')::date,NULL::date,2
 FROM public.sales_records s JOIN public.listings l ON l.id=s.listing_id WHERE s.sold_at IS NOT NULL AND l.deleted_at IS NULL
 UNION ALL
 SELECT l.machine_id,'sold',today.d,NULL::date,2 FROM public.listings l,today
 WHERE l.kind='sale' AND l.sale_status='sold' AND l.deleted_at IS NULL
 UNION ALL
 SELECT l.machine_id,CASE l.rental_status WHEN 'rented' THEN 'rented' WHEN 'reserved' THEN 'reserved' ELSE 'available' END,
 today.d,NULL::date,3 FROM public.listings l,today
 WHERE l.kind='rental' AND l.rental_status IN ('rented','reserved','available') AND l.deleted_at IS NULL
 AND NOT EXISTS(SELECT 1 FROM private.machine_calendar_events e WHERE e.machine_id=l.machine_id)
 AND NOT EXISTS(SELECT 1 FROM public.rental_reservations r JOIN public.listings x ON x.id=r.listing_id WHERE x.machine_id=l.machine_id)
 AND NOT EXISTS(SELECT 1 FROM public.maintenance_events m WHERE m.machine_id=l.machine_id)
 ),
 effective AS (
 SELECT r.machine_id,private.calendar_effective_status(r.status,r.ends_on,today.d) AS status,
 r.starts_on,CASE WHEN r.ends_on<today.d THEN NULL::date ELSE r.ends_on END AS ends_on,r.priority
 FROM raw r,today
 UNION ALL
 SELECT o.machine_id,o.status,o.starts_on,o.ends_on,0 FROM private.machine_calendar_overrides o,today
 WHERE o.enabled AND o.starts_on<=today.d AND (o.ends_on IS NULL OR o.ends_on>=today.d)
 )
 SELECT DISTINCT ON(l.id) l.id,e.status,e.ends_on
 FROM public.listings l JOIN public.machines m ON m.id=l.machine_id JOIN effective e ON e.machine_id=m.id
 WHERE l.review_status='approved' AND l.publication_status='published' AND l.deleted_at IS NULL
 AND m.review_status='approved' AND m.publication_status='published' AND m.deleted_at IS NULL
 ORDER BY l.id,CASE WHEN e.priority=-1 THEN -1 WHEN e.priority=0 THEN 0 WHEN e.status='sold' THEN 1 WHEN e.status='repair' THEN 2
 WHEN e.status='rented' THEN 3 WHEN e.status='reserved' THEN 4 ELSE 5 END,e.starts_on DESC,e.priority;
$$;
NOTIFY pgrst,'reload schema';
COMMIT;
