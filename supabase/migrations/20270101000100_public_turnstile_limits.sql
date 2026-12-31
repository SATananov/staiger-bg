-- Shared rate limits for verified public submissions. Apply as a new migration.
BEGIN;
CREATE TABLE private.public_turnstile_limits (
  bucket text NOT NULL,
  action text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL,
  PRIMARY KEY (bucket, action, window_start)
);
CREATE INDEX public_turnstile_limits_window_idx ON private.public_turnstile_limits (window_start);
ALTER TABLE private.public_turnstile_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.public_turnstile_limits FROM PUBLIC, anon, authenticated, service_role;
CREATE FUNCTION public.limit_public_turnstile_submission(p_bucket text, p_action text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, private AS $$
DECLARE n integer; total integer; w timestamptz := date_bin(interval '5 minutes', now(), timestamptz '2000-01-01 00:00:00+00');
BEGIN
  IF p_bucket IS NULL OR p_bucket !~ '^[a-f0-9]{64}$' OR p_action IS NULL
    OR p_action NOT IN ('rental','service','sales','transport','contact') THEN RETURN false; END IF;
  INSERT INTO private.public_turnstile_limits VALUES (p_bucket,p_action,w,1)
  ON CONFLICT (bucket,action,window_start) DO UPDATE SET hits=LEAST(private.public_turnstile_limits.hits,10)+1
  RETURNING hits INTO n;
  IF n > 10 THEN RETURN false; END IF;
  INSERT INTO private.public_turnstile_limits VALUES ('global','all',w,1)
  ON CONFLICT (bucket,action,window_start) DO UPDATE SET hits=LEAST(private.public_turnstile_limits.hits,300)+1
  RETURNING hits INTO total;
  IF random() < 0.01 THEN
    DELETE FROM private.public_turnstile_limits WHERE window_start < now()-interval '2 days';
  END IF;
  RETURN total <= 300;
END $$;
REVOKE ALL ON FUNCTION public.limit_public_turnstile_submission(text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.limit_public_turnstile_submission(text,text) TO service_role;
COMMIT;
