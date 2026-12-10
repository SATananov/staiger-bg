BEGIN;

-- Keep the existing PHASE 04 role model authoritative. RLS and privileged
-- functions now require a verified MFA assurance level as well as an active
-- staff role. Public publication policies do not depend on this helper.
CREATE OR REPLACE FUNCTION private.has_role(required public.user_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private, auth
AS $$
  SELECT COALESCE(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    AND EXISTS (
      SELECT 1
      FROM private.user_roles ur
      JOIN private.profiles p USING (user_id)
      WHERE ur.user_id = auth.uid()
        AND ur.role = required
        AND p.disabled_at IS NULL
    )
$$;
REVOKE ALL ON FUNCTION private.has_role(public.user_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.has_role(public.user_role) TO authenticated;

-- Preserve the PHASE 04 last-owner safeguard while counting only active owners.
CREATE OR REPLACE FUNCTION private.revoke_app_role(target_user uuid, target_role public.user_role)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
BEGIN
  IF NOT private.has_role('owner') THEN RAISE EXCEPTION 'owner authority required' USING ERRCODE = '42501'; END IF;
  IF target_role = 'owner' AND (SELECT count(*) FROM private.user_roles ur
       JOIN private.profiles p USING (user_id)
       WHERE ur.role = 'owner' AND p.disabled_at IS NULL) <= 1 THEN
    RAISE EXCEPTION 'cannot revoke the last active owner role' USING ERRCODE = '23514';
  END IF;
  DELETE FROM private.user_roles WHERE user_id = target_user AND role = target_role;
  INSERT INTO private.audit_events(actor_id, action, entity_type, metadata)
    VALUES (auth.uid(), 'role_revoked', 'private.user_roles',
      jsonb_build_object('target_user', target_user, 'role', target_role));
END $$;
REVOKE ALL ON FUNCTION private.revoke_app_role(uuid, public.user_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.revoke_app_role(uuid, public.user_role) TO authenticated;

CREATE TABLE private.staff_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (email = lower(trim(email)) AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  requested_role public.user_role NOT NULL,
  invited_by uuid NOT NULL,
  status text NOT NULL DEFAULT 'preparing' CHECK (status IN ('preparing','sent','accepted','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_user_id uuid,
  CHECK ((status = 'accepted') = (accepted_at IS NOT NULL AND accepted_user_id IS NOT NULL)),
  CHECK ((status = 'preparing' AND sent_at IS NULL)
      OR (status IN ('sent','accepted') AND sent_at IS NOT NULL)
      OR status = 'cancelled')
);
CREATE UNIQUE INDEX staff_invitations_one_open_email
  ON private.staff_invitations (email)
  WHERE status IN ('preparing','sent');
CREATE INDEX staff_invitations_expiry_idx
  ON private.staff_invitations (expires_at)
  WHERE status IN ('preparing','sent');
REVOKE ALL ON private.staff_invitations FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.phase06_current_staff_roles()
RETURNS public.user_role[]
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
  SELECT COALESCE(array_agg(ur.role ORDER BY ur.role), ARRAY[]::public.user_role[])
  FROM private.user_roles ur
  JOIN private.profiles p USING (user_id)
  WHERE ur.user_id = auth.uid() AND p.disabled_at IS NULL
$$;
REVOKE ALL ON FUNCTION public.phase06_current_staff_roles() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.phase06_current_staff_roles() TO authenticated;

CREATE OR REPLACE FUNCTION public.phase06_owner_staff_list()
RETURNS TABLE(user_id uuid, display_name text, roles public.user_role[], disabled_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT p.user_id, p.display_name,
      COALESCE(array_agg(ur.role ORDER BY ur.role) FILTER (WHERE ur.role IS NOT NULL), ARRAY[]::public.user_role[]),
      p.disabled_at
    FROM private.profiles p
    LEFT JOIN private.user_roles ur USING (user_id)
    GROUP BY p.user_id, p.display_name, p.disabled_at
    ORDER BY p.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.phase06_owner_invitation_list()
RETURNS TABLE(invitation_id uuid, email text, requested_role public.user_role, status text, expires_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT i.id, i.email, i.requested_role, i.status, i.expires_at
    FROM private.staff_invitations i
    WHERE i.status IN ('preparing','sent')
    ORDER BY i.created_at DESC;
END $$;

CREATE OR REPLACE FUNCTION public.phase06_request_staff_invitation(p_email text, p_role public.user_role)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
DECLARE v_email text := lower(trim(p_email)); v_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE = '42501';
  END IF;
  IF v_email IS NULL OR length(v_email) > 254 OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'invalid invitation address' USING ERRCODE = '22023';
  END IF;
  UPDATE private.staff_invitations SET status = 'cancelled'
   WHERE email = v_email AND status IN ('preparing','sent') AND expires_at <= now();
  INSERT INTO private.staff_invitations(email, requested_role, invited_by)
    VALUES (v_email, p_role, auth.uid()) RETURNING id INTO v_id;
  INSERT INTO private.audit_events(actor_id, action, entity_type, entity_id, metadata)
    VALUES (auth.uid(), 'staff_invitation_prepared', 'private.staff_invitations', v_id,
      jsonb_build_object('role', p_role));
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.phase06_mark_staff_invitation_sent(p_invitation_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE = '42501';
  END IF;
  UPDATE private.staff_invitations SET status = 'sent', sent_at = now()
   WHERE id = p_invitation_id AND invited_by = auth.uid() AND status = 'preparing' AND expires_at > now();
  IF NOT FOUND THEN RAISE EXCEPTION 'invitation cannot be activated' USING ERRCODE = '42501'; END IF;
  INSERT INTO private.audit_events(actor_id, action, entity_type, entity_id)
    VALUES (auth.uid(), 'staff_invitation_sent', 'private.staff_invitations', p_invitation_id);
END $$;

CREATE OR REPLACE FUNCTION public.phase06_cancel_staff_invitation(p_invitation_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE = '42501';
  END IF;
  UPDATE private.staff_invitations SET status = 'cancelled'
   WHERE id = p_invitation_id AND status IN ('preparing','sent');
  IF NOT FOUND THEN RAISE EXCEPTION 'invitation cannot be cancelled' USING ERRCODE = '42501'; END IF;
  INSERT INTO private.audit_events(actor_id, action, entity_type, entity_id)
    VALUES (auth.uid(), 'staff_invitation_cancelled', 'private.staff_invitations', p_invitation_id);
END $$;

CREATE OR REPLACE FUNCTION public.phase06_activate_staff_invitation()
RETURNS public.user_role
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
DECLARE v_email text := lower(COALESCE(auth.jwt() ->> 'email', '')); v_verified boolean := false; v_inv private.staff_invitations%ROWTYPE;
BEGIN
  SELECT lower(u.email) = v_email AND u.email_confirmed_at IS NOT NULL
    INTO v_verified FROM auth.users u WHERE u.id = auth.uid();
  IF auth.uid() IS NULL OR NOT COALESCE(v_verified, false) THEN
    RAISE EXCEPTION 'verified invited identity required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_inv FROM private.staff_invitations
   WHERE email = v_email AND status = 'sent' AND expires_at > now()
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invitation unavailable' USING ERRCODE = '42501'; END IF;
  INSERT INTO private.profiles(user_id) VALUES (auth.uid()) ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO private.user_roles(user_id, role, granted_by)
    VALUES (auth.uid(), v_inv.requested_role, v_inv.invited_by)
    ON CONFLICT (user_id, role) DO NOTHING;
  UPDATE private.staff_invitations SET status = 'accepted', accepted_at = now(), accepted_user_id = auth.uid()
   WHERE id = v_inv.id;
  INSERT INTO private.audit_events(actor_id, action, entity_type, entity_id, metadata)
    VALUES (auth.uid(), 'staff_invitation_accepted', 'private.staff_invitations', v_inv.id,
      jsonb_build_object('role', v_inv.requested_role));
  RETURN v_inv.requested_role;
END $$;

CREATE OR REPLACE FUNCTION public.phase06_set_staff_role(p_user_id uuid, p_role public.user_role, p_grant boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE = '42501';
  END IF;
  IF p_grant THEN
    PERFORM private.assign_app_role(p_user_id, p_role);
  ELSE
    PERFORM private.revoke_app_role(p_user_id, p_role);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase06_set_staff_suspended(p_user_id uuid, p_suspended boolean)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.has_role('owner') THEN
    RAISE EXCEPTION 'owner with verified MFA required' USING ERRCODE = '42501';
  END IF;
  IF p_suspended AND EXISTS (
    SELECT 1 FROM private.user_roles WHERE user_id = p_user_id AND role = 'owner'
  ) AND (SELECT count(*) FROM private.user_roles ur JOIN private.profiles p USING (user_id)
           WHERE ur.role = 'owner' AND p.disabled_at IS NULL) <= 1 THEN
    RAISE EXCEPTION 'cannot suspend the last active owner' USING ERRCODE = '23514';
  END IF;
  UPDATE private.profiles SET disabled_at = CASE WHEN p_suspended THEN now() ELSE NULL END
   WHERE user_id = p_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'staff profile not found' USING ERRCODE = 'P0002'; END IF;
  INSERT INTO private.audit_events(actor_id, action, entity_type, entity_id, metadata)
    VALUES (auth.uid(), CASE WHEN p_suspended THEN 'staff_suspended' ELSE 'staff_reactivated' END,
      'private.profiles', p_user_id, '{}'::jsonb);
END $$;

-- Media lookup exposes only the same approved, published derivatives already
-- selected by the private Phase 05 view. Originals and private documents never
-- pass through this function.
CREATE OR REPLACE FUNCTION public.phase06_approved_media_object(p_asset_id uuid, p_variant text DEFAULT 'main')
RETURNS TABLE(asset_id uuid, variant text, bucket_id text, object_key text, mime_type text, byte_size bigint)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private, public, auth
AS $$
  SELECT v.asset_id, v.variant_name, v.storage_bucket, v.storage_key, v.mime_type, v.byte_size
  FROM private.approved_media_variants v
  WHERE v.asset_id = p_asset_id AND v.variant_name = p_variant
$$;

CREATE OR REPLACE FUNCTION public.phase06_authorized_document_object(p_asset_id uuid)
RETURNS TABLE(asset_id uuid, bucket_id text, object_key text, mime_type text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, private, public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'verified staff authority required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT a.id, a.storage_bucket, a.storage_key, a.mime_type
    FROM public.media_assets a
    JOIN public.listing_documents d ON d.media_id = a.id
    WHERE a.id = p_asset_id AND a.variant_name = 'original'
      AND a.media_kind IN ('document','private_document')
      AND (a.media_kind <> 'private_document' OR private.has_role('owner'))
      AND a.mime_type = 'application/pdf' AND a.deleted_at IS NULL
      AND a.storage_bucket = CASE WHEN a.media_kind = 'private_document'
        THEN 'private-documents' ELSE 'machine-documents' END;
END $$;

-- A private PDF association must also remain hidden from non-owners, including
-- authenticated editors covered by the older permissive PHASE 04 staff policy.
CREATE POLICY phase06_private_document_relation_guard
  ON public.listing_documents AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (EXISTS (
    SELECT 1 FROM public.media_assets a
    WHERE a.id = listing_documents.media_id
      AND (a.media_kind <> 'private_document' OR private.has_role('owner'))
  ));

CREATE OR REPLACE FUNCTION public.phase06_attach_media(p_entity_kind text, p_entity_id uuid, p_media_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, public, auth
AS $$
DECLARE v_media public.media_assets%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'admin with verified MFA required' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_media FROM public.media_assets WHERE id = p_media_id AND variant_name = 'original' AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'active original media not found' USING ERRCODE = 'P0002'; END IF;
  IF (p_entity_kind = 'machine' AND v_media.media_kind <> 'image')
     OR (p_entity_kind = 'category' AND v_media.media_kind <> 'category')
     OR (p_entity_kind = 'company' AND v_media.media_kind <> 'company')
     OR (p_entity_kind = 'project' AND v_media.media_kind <> 'project')
     OR (p_entity_kind = 'document' AND v_media.media_kind <> 'document')
     OR (p_entity_kind = 'private_document' AND v_media.media_kind <> 'private_document') THEN
    RAISE EXCEPTION 'media kind does not match entity kind' USING ERRCODE = '23514';
  END IF;
  IF p_entity_kind = 'machine' THEN
    IF NOT EXISTS (SELECT 1 FROM public.machines WHERE id = p_entity_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'machine unavailable' USING ERRCODE = 'P0002'; END IF;
    INSERT INTO public.machine_media(machine_id, media_id, sort_order) VALUES (p_entity_id, p_media_id, 0) ON CONFLICT DO NOTHING;
  ELSIF p_entity_kind = 'category' THEN
    IF NOT EXISTS (SELECT 1 FROM public.categories WHERE id = p_entity_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'category unavailable' USING ERRCODE = 'P0002'; END IF;
    INSERT INTO public.category_media(category_id, media_id, sort_order) VALUES (p_entity_id, p_media_id, 0) ON CONFLICT DO NOTHING;
  ELSIF p_entity_kind = 'company' THEN
    IF NOT EXISTS (SELECT 1 FROM public.company_profile WHERE id = p_entity_id) THEN RAISE EXCEPTION 'company unavailable' USING ERRCODE = 'P0002'; END IF;
    INSERT INTO public.company_media(company_id, media_id, sort_order) VALUES (p_entity_id, p_media_id, 0) ON CONFLICT DO NOTHING;
  ELSIF p_entity_kind = 'project' THEN
    IF NOT EXISTS (SELECT 1 FROM public.projects WHERE id = p_entity_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'project unavailable' USING ERRCODE = 'P0002'; END IF;
    INSERT INTO public.project_media(project_id, media_id, sort_order) VALUES (p_entity_id, p_media_id, 0) ON CONFLICT DO NOTHING;
  ELSIF p_entity_kind IN ('document','private_document') THEN
    IF p_entity_kind = 'private_document' AND NOT private.has_role('owner') THEN
      RAISE EXCEPTION 'owner authority required for private documents' USING ERRCODE = '42501';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.listings WHERE id = p_entity_id AND deleted_at IS NULL) THEN RAISE EXCEPTION 'listing unavailable' USING ERRCODE = 'P0002'; END IF;
    INSERT INTO public.listing_documents(listing_id, media_id, document_role)
      VALUES (p_entity_id, p_media_id, CASE WHEN p_entity_kind = 'private_document' THEN 'private' ELSE 'technical' END)
      ON CONFLICT DO NOTHING;
  ELSE
    RAISE EXCEPTION 'unsupported media entity kind' USING ERRCODE = '22023';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.phase06_set_machine_main_image(p_machine_id uuid, p_media_id uuid)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, public, auth
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT (private.has_role('owner') OR private.has_role('admin')) THEN
    RAISE EXCEPTION 'admin with verified MFA required' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.machine_media WHERE machine_id = p_machine_id AND media_id = p_media_id AND deleted_at IS NULL) THEN
    RAISE EXCEPTION 'active machine media relation not found' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.machine_media SET is_main = false WHERE machine_id = p_machine_id AND deleted_at IS NULL AND is_main;
  UPDATE public.machine_media SET is_main = true WHERE machine_id = p_machine_id AND media_id = p_media_id AND deleted_at IS NULL;
END $$;

-- Only tightly scoped entry points are API callable. No private table is added
-- to PostgREST's exposed schema list and storage.objects remains Supabase-owned.
REVOKE ALL ON FUNCTION public.phase06_request_staff_invitation(text, public.user_role) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_mark_staff_invitation_sent(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_cancel_staff_invitation(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_activate_staff_invitation() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_set_staff_role(uuid, public.user_role, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_set_staff_suspended(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_authorized_document_object(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_attach_media(text, uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_set_machine_main_image(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_current_staff_roles() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_owner_staff_list() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.phase06_owner_invitation_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.phase06_current_staff_roles() TO authenticated;
GRANT EXECUTE ON FUNCTION public.phase06_owner_staff_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.phase06_owner_invitation_list() TO authenticated;
GRANT EXECUTE ON FUNCTION public.phase06_request_staff_invitation(text, public.user_role),
  public.phase06_mark_staff_invitation_sent(uuid), public.phase06_cancel_staff_invitation(uuid),
  public.phase06_activate_staff_invitation(), public.phase06_set_staff_role(uuid, public.user_role, boolean),
  public.phase06_set_staff_suspended(uuid, boolean), public.phase06_authorized_document_object(uuid),
  public.phase06_attach_media(text, uuid, uuid), public.phase06_set_machine_main_image(uuid, uuid)
  TO authenticated;
REVOKE ALL ON FUNCTION public.phase06_approved_media_object(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.phase06_approved_media_object(uuid, text) TO anon, authenticated;

COMMIT;
