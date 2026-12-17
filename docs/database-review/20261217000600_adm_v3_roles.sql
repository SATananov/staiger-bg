-- ADM-V3, step 1: additive enum only. Execute and COMMIT separately
-- before step 2. Existing roles, assignments and identities are unchanged.
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'clerk';
ALTER TYPE public.user_role ADD VALUE IF NOT EXISTS 'employee';
