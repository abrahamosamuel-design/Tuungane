-- ============================================================
-- Tuungane redesign: affiliate programme, review replies, service view counter
-- Safe to re-run (IF NOT EXISTS / OR REPLACE everywhere).
-- ============================================================

-- 1) Service view counter ------------------------------------------------------
ALTER TABLE public.profile_services
  ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.increment_service_view(p_service_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.profile_services SET view_count = view_count + 1 WHERE id = p_service_id;
$$;
REVOKE ALL ON FUNCTION public.increment_service_view(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_service_view(uuid) TO service_role;

-- 2) Provider replies to reviews ----------------------------------------------
-- review_source: 'review' (public.reviews) or 'feedback' (public.service_feedback)
CREATE TABLE IF NOT EXISTS public.review_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_source text NOT NULL CHECK (review_source IN ('review', 'feedback')),
  review_id uuid NOT NULL,
  provider_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (review_source, review_id)
);
CREATE INDEX IF NOT EXISTS review_replies_provider_idx ON public.review_replies(provider_user_id);
ALTER TABLE public.review_replies ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS review_replies_read ON public.review_replies;
CREATE POLICY review_replies_read ON public.review_replies FOR SELECT USING (true);
GRANT SELECT ON public.review_replies TO anon, authenticated;
GRANT ALL ON public.review_replies TO service_role;

-- 3) Affiliate programme -------------------------------------------------------
-- Products (or services) that owners pay affiliates to promote.
CREATE TABLE IF NOT EXISTS public.affiliate_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.profile_services(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  image_url text,
  destination_url text NOT NULL,          -- internal path (/service/<id>) or https URL
  brand_name text,
  cpc_ugx integer NOT NULL DEFAULT 0 CHECK (cpc_ugx >= 0),   -- pay per counted click
  cpv_ugx integer NOT NULL DEFAULT 0 CHECK (cpv_ugx >= 0),   -- pay per verified view
  budget_ugx integer NOT NULL DEFAULT 0 CHECK (budget_ugx >= 0),
  spent_ugx integer NOT NULL DEFAULT 0 CHECK (spent_ugx >= 0),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('pending', 'active', 'paused', 'ended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS affiliate_products_status_idx ON public.affiliate_products(status);
CREATE INDEX IF NOT EXISTS affiliate_products_owner_idx ON public.affiliate_products(owner_user_id);

-- One tracking link per affiliate per product.
CREATE TABLE IF NOT EXISTS public.affiliate_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.affiliate_products(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  clicks integer NOT NULL DEFAULT 0,          -- counted (billable) clicks
  raw_clicks integer NOT NULL DEFAULT 0,      -- every hit, incl. duplicates
  earned_ugx integer NOT NULL DEFAULT 0,      -- clicks + verified views earnings
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);
CREATE INDEX IF NOT EXISTS affiliate_links_user_idx ON public.affiliate_links(user_id);

-- Click log. A click counts once per visitor (ip_hash) per link per 24h.
CREATE TABLE IF NOT EXISTS public.affiliate_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL REFERENCES public.affiliate_links(id) ON DELETE CASCADE,
  ip_hash text,
  user_agent text,
  referer text,
  counted boolean NOT NULL DEFAULT false,
  amount_ugx integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS affiliate_clicks_link_time_idx ON public.affiliate_clicks(link_id, created_at DESC);

-- Social posts the affiliate submits so their views can be counted.
CREATE TABLE IF NOT EXISTS public.affiliate_social_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  link_id uuid NOT NULL REFERENCES public.affiliate_links(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('tiktok', 'instagram', 'facebook', 'x', 'youtube', 'other')),
  url text NOT NULL,
  reported_views integer NOT NULL DEFAULT 0,  -- what the affiliate says
  verified_views integer NOT NULL DEFAULT 0,  -- what an admin confirmed (paid on this)
  status text NOT NULL DEFAULT 'checking' CHECK (status IN ('checking', 'verified', 'rejected')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  UNIQUE (link_id, url)
);
CREATE INDEX IF NOT EXISTS affiliate_social_posts_user_idx ON public.affiliate_social_posts(user_id);

-- Withdrawal requests (processed by an admin).
CREATE TABLE IF NOT EXISTS public.affiliate_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_ugx integer NOT NULL CHECK (amount_ugx >= 20000),
  method text NOT NULL CHECK (method IN ('mtn', 'airtel', 'bank')),
  account text NOT NULL,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'paid', 'rejected')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS affiliate_payouts_user_idx ON public.affiliate_payouts(user_id);

-- RLS: users read their own rows; products are readable by everyone signed in.
-- All writes go through the backend (service role).
ALTER TABLE public.affiliate_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.affiliate_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS aff_products_read ON public.affiliate_products;
CREATE POLICY aff_products_read ON public.affiliate_products FOR SELECT TO authenticated
  USING (status = 'active' OR owner_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS aff_links_own ON public.affiliate_links;
CREATE POLICY aff_links_own ON public.affiliate_links FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS aff_posts_own ON public.affiliate_social_posts;
CREATE POLICY aff_posts_own ON public.affiliate_social_posts FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS aff_payouts_own ON public.affiliate_payouts;
CREATE POLICY aff_payouts_own ON public.affiliate_payouts FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
DROP POLICY IF EXISTS aff_clicks_admin ON public.affiliate_clicks;
CREATE POLICY aff_clicks_admin ON public.affiliate_clicks FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

GRANT SELECT ON public.affiliate_products, public.affiliate_links, public.affiliate_clicks,
  public.affiliate_social_posts, public.affiliate_payouts TO authenticated;
GRANT ALL ON public.affiliate_products, public.affiliate_links, public.affiliate_clicks,
  public.affiliate_social_posts, public.affiliate_payouts TO service_role;

-- Atomic click recorder: logs the hit, and if billable (first from this visitor in 24h,
-- product active and budget left) credits the affiliate and spends the owner's budget.
CREATE OR REPLACE FUNCTION public.record_affiliate_click(
  p_code text, p_ip_hash text, p_user_agent text, p_referer text
)
RETURNS TABLE (destination_url text, counted boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_link public.affiliate_links%ROWTYPE;
  v_prod public.affiliate_products%ROWTYPE;
  v_dup boolean := false;
  v_count boolean := false;
  v_amount integer := 0;
BEGIN
  SELECT * INTO v_link FROM public.affiliate_links WHERE code = p_code;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  SELECT * INTO v_prod FROM public.affiliate_products WHERE id = v_link.product_id FOR UPDATE;

  IF p_ip_hash IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.affiliate_clicks
      WHERE link_id = v_link.id AND ip_hash = p_ip_hash AND counted
        AND created_at > now() - interval '24 hours'
    ) INTO v_dup;
  END IF;

  IF v_link.active AND v_prod.status = 'active' AND NOT v_dup
     AND v_prod.cpc_ugx > 0 AND v_prod.spent_ugx + v_prod.cpc_ugx <= v_prod.budget_ugx THEN
    v_count := true;
    v_amount := v_prod.cpc_ugx;
    UPDATE public.affiliate_products SET spent_ugx = spent_ugx + v_amount, updated_at = now() WHERE id = v_prod.id;
  END IF;

  INSERT INTO public.affiliate_clicks (link_id, ip_hash, user_agent, referer, counted, amount_ugx)
  VALUES (v_link.id, p_ip_hash, left(p_user_agent, 300), left(p_referer, 500), v_count, v_amount);

  UPDATE public.affiliate_links
     SET raw_clicks = raw_clicks + 1,
         clicks = clicks + CASE WHEN v_count THEN 1 ELSE 0 END,
         earned_ugx = earned_ugx + v_amount
   WHERE id = v_link.id;

  RETURN QUERY SELECT v_prod.destination_url, v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.record_affiliate_click(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_affiliate_click(text, text, text, text) TO service_role;

-- Admin helper: verify a social post's views and pay for them (capped by budget).
CREATE OR REPLACE FUNCTION public.verify_affiliate_post(p_post_id uuid, p_views integer, p_note text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_post public.affiliate_social_posts%ROWTYPE;
  v_link public.affiliate_links%ROWTYPE;
  v_prod public.affiliate_products%ROWTYPE;
  v_new_views integer;
  v_amount integer;
BEGIN
  SELECT * INTO v_post FROM public.affiliate_social_posts WHERE id = p_post_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'post not found'; END IF;
  SELECT * INTO v_link FROM public.affiliate_links WHERE id = v_post.link_id;
  SELECT * INTO v_prod FROM public.affiliate_products WHERE id = v_link.product_id FOR UPDATE;

  v_new_views := GREATEST(p_views - v_post.verified_views, 0);
  v_amount := LEAST(v_new_views * v_prod.cpv_ugx, GREATEST(v_prod.budget_ugx - v_prod.spent_ugx, 0));

  UPDATE public.affiliate_social_posts
     SET verified_views = GREATEST(p_views, verified_views), status = 'verified',
         admin_note = COALESCE(p_note, admin_note), reviewed_at = now()
   WHERE id = p_post_id;
  UPDATE public.affiliate_products SET spent_ugx = spent_ugx + v_amount, updated_at = now() WHERE id = v_prod.id;
  UPDATE public.affiliate_links SET earned_ugx = earned_ugx + v_amount WHERE id = v_link.id;
  RETURN v_amount;
END;
$$;
REVOKE ALL ON FUNCTION public.verify_affiliate_post(uuid, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_affiliate_post(uuid, integer, text) TO service_role;

-- Withdrawal request: checks the balance and inserts atomically (one at a time per user).
CREATE OR REPLACE FUNCTION public.request_affiliate_payout(
  p_user_id uuid, p_amount integer, p_method text, p_account text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_earned integer;
  v_out integer;
  v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('aff_payout_' || p_user_id::text));
  IF p_amount < 20000 THEN RAISE EXCEPTION 'minimum_withdrawal'; END IF;
  SELECT COALESCE(SUM(earned_ugx), 0) INTO v_earned FROM public.affiliate_links WHERE user_id = p_user_id;
  SELECT COALESCE(SUM(amount_ugx), 0) INTO v_out FROM public.affiliate_payouts
    WHERE user_id = p_user_id AND status IN ('processing', 'paid');
  IF p_amount > v_earned - v_out THEN RAISE EXCEPTION 'insufficient_balance'; END IF;
  INSERT INTO public.affiliate_payouts (user_id, amount_ugx, method, account)
    VALUES (p_user_id, p_amount, p_method, p_account)
    RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.request_affiliate_payout(uuid, integer, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_affiliate_payout(uuid, integer, text, text) TO service_role;
