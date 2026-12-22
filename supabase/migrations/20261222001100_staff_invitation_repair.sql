-- Only server-side service role can inspect whether an Auth account has a password.
CREATE OR REPLACE FUNCTION public.staff_invitation_identity_kind(p_email text)
RETURNS text LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, auth
AS $$
  SELECT CASE WHEN u.email_confirmed_at IS NULL THEN 'unconfirmed'
              WHEN coalesce(u.encrypted_password, '') = '' AND coalesce(u.raw_app_meta_data->'providers', '[]'::jsonb) = '["email"]'::jsonb THEN 'confirmed_without_password'
              WHEN coalesce(u.encrypted_password, '') <> '' THEN 'confirmed_with_password'
              ELSE 'unsupported' END
  FROM auth.users u WHERE lower(u.email) = lower(trim(p_email))
  ORDER BY u.created_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.staff_invitation_identity_kind(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_invitation_identity_kind(text) TO service_role;

CREATE TABLE IF NOT EXISTS private.staff_invitation_link_tokens (
  invitation_id uuid PRIMARY KEY REFERENCES private.staff_invitations(id) ON DELETE CASCADE,
  digest text NOT NULL UNIQUE CHECK (digest ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz NOT NULL,
  auth_token_hash text,
  auth_type text CHECK (auth_type IN ('invite','recovery'))
);
ALTER TABLE private.staff_invitation_link_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.staff_invitation_link_tokens FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.staff_invitation_store_link(p_id uuid, p_digest text, p_auth_hash text DEFAULT NULL, p_auth_type text DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private
AS $$
DECLARE v_expires timestamptz;
BEGIN
  IF p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' OR
     (p_auth_type IS NOT NULL AND (p_auth_type NOT IN ('invite','recovery') OR coalesce(length(p_auth_hash),0) NOT BETWEEN 1 AND 2048)) OR
     (p_auth_type IS NULL AND p_auth_hash IS NOT NULL) THEN RETURN false; END IF;
  SELECT expires_at INTO v_expires FROM private.staff_invitations
    WHERE id = p_id AND status IN ('preparing','sent') AND expires_at > now() FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO private.staff_invitation_link_tokens(invitation_id, digest, expires_at, auth_token_hash, auth_type)
    VALUES (p_id, p_digest, least(v_expires, now() + interval '1 hour'), p_auth_hash, p_auth_type)
    ON CONFLICT (invitation_id) DO UPDATE SET digest = excluded.digest, expires_at = excluded.expires_at,
      auth_token_hash = excluded.auth_token_hash, auth_type = excluded.auth_type;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.staff_invitation_store_link(uuid,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_invitation_store_link(uuid,text,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.staff_invitation_accept_link(p_digest text)
RETURNS public.user_role LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private, auth, public
AS $$
DECLARE v_id uuid; v_email text; v_role public.user_role;
BEGIN
  IF auth.uid() IS NULL OR p_digest !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'invalid invitation' USING ERRCODE = '42501';
  END IF;
  SELECT lower(email) INTO v_email FROM auth.users
    WHERE id = auth.uid() AND email_confirmed_at IS NOT NULL;
  IF v_email IS NULL THEN RAISE EXCEPTION 'verified identity required' USING ERRCODE = '42501'; END IF;
  SELECT i.id INTO v_id FROM private.staff_invitation_link_tokens t
    JOIN private.staff_invitations i ON i.id = t.invitation_id
    WHERE t.digest = p_digest AND t.auth_type IS NULL AND t.expires_at > now() AND i.expires_at > now()
      AND i.status = 'sent' AND i.email = v_email
    FOR UPDATE OF t, i;
  IF NOT FOUND THEN RAISE EXCEPTION 'invitation unavailable' USING ERRCODE = '42501'; END IF;
  v_role := public.phase06_activate_staff_invitation();
  DELETE FROM private.staff_invitation_link_tokens WHERE invitation_id = v_id;
  RETURN v_role;
END $$;
REVOKE ALL ON FUNCTION public.staff_invitation_accept_link(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.staff_invitation_accept_link(text) TO authenticated;


-- Called only by the server after an explicit confirmation, so link previews
-- cannot consume an invitation. The Supabase credential stays out of URLs.
CREATE OR REPLACE FUNCTION public.staff_invitation_claim_auth_link(p_digest text)
RETURNS TABLE(token_hash text, verification_type text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, private
AS $$
DECLARE v_id uuid;
BEGIN
  IF p_digest IS NULL OR p_digest !~ '^[0-9a-f]{64}$' THEN RETURN; END IF;
  SELECT t.invitation_id INTO v_id FROM private.staff_invitation_link_tokens t
    JOIN private.staff_invitations i ON i.id = t.invitation_id
    WHERE t.digest = p_digest AND t.auth_type IS NOT NULL
      AND t.expires_at > now() AND i.expires_at > now() AND i.status = 'sent'
    FOR UPDATE OF t, i;
  IF NOT FOUND THEN RETURN; END IF;
  RETURN QUERY DELETE FROM private.staff_invitation_link_tokens t
    WHERE t.invitation_id = v_id RETURNING t.auth_token_hash, t.auth_type;
END $$;
REVOKE ALL ON FUNCTION public.staff_invitation_claim_auth_link(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.staff_invitation_claim_auth_link(text) TO service_role;
