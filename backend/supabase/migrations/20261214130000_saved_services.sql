-- Services a member has hearted ("Saved"). service_id is a profile_services id, or a
-- legacy directory listing id, so there is no foreign key; deleted services are simply skipped.
CREATE TABLE IF NOT EXISTS public.saved_services (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  service_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, service_id)
);
CREATE INDEX IF NOT EXISTS saved_services_user_time_idx ON public.saved_services(user_id, created_at DESC);
ALTER TABLE public.saved_services ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS saved_services_own ON public.saved_services;
CREATE POLICY saved_services_own ON public.saved_services FOR SELECT TO authenticated USING (auth.uid() = user_id);
GRANT SELECT ON public.saved_services TO authenticated;
GRANT ALL ON public.saved_services TO service_role;
