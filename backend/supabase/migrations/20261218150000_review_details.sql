-- Richer reviews from the "Write a review" screen (after Call / WhatsApp on a service).
-- Existing reviews keep working; all new columns are optional.
ALTER TABLE public.reviews
  ADD COLUMN IF NOT EXISTS service_id uuid,                               -- profile_services.id (or legacy listing id)
  ADD COLUMN IF NOT EXISTS hired text CHECK (hired IN ('yes', 'not_yet', 'no')),
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS media_urls text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_reviews_service ON public.reviews(service_id);
