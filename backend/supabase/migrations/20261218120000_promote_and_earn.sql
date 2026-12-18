-- =============================================================================
-- Promote & Earn (enquiry rewards, customer bonuses, rankings, fraud review)
-- 1 credit = UGX 1,000. Campaigns are prepaid; 90% goes to the promoter reward
-- pool, 10% is the Tuungane fee. Earned credits are kept apart from bought
-- credits (credit_wallets) and are the only credits that can be withdrawn.
-- All writes go through the backend (service role); RLS is on with no policies.
-- =============================================================================

-- Programme switches -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pe_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enquiry_rewards boolean NOT NULL DEFAULT true,
  customer_bonuses boolean NOT NULL DEFAULT true,
  auto_fraud boolean NOT NULL DEFAULT true,
  nationwide boolean NOT NULL DEFAULT false,      -- off = campaigns only in pilot_area
  pilot_area text NOT NULL DEFAULT 'Entebbe',
  approve_hours integer NOT NULL DEFAULT 72,
  attribution_days integer NOT NULL DEFAULT 30,
  min_withdraw_credits integer NOT NULL DEFAULT 10,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.pe_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- Campaigns ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pe_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  service_id uuid REFERENCES public.profile_services(id) ON DELETE SET NULL,
  title text NOT NULL,
  cover_url text,
  area text NOT NULL DEFAULT '',
  radius_km integer NOT NULL DEFAULT 15,
  budget_ugx integer NOT NULL CHECK (budget_ugx >= 20000 AND budget_ugx % 1000 = 0),
  pool_credits integer NOT NULL CHECK (pool_credits > 0),
  fee_credits integer NOT NULL CHECK (fee_credits >= 0),
  reward_per_enquiry integer NOT NULL CHECK (reward_per_enquiry BETWEEN 1 AND 10),
  bonus_per_customer integer NOT NULL DEFAULT 0 CHECK (bonus_per_customer BETWEEN 0 AND 50),
  duration_days integer NOT NULL CHECK (duration_days IN (7, 14, 30)),
  status text NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'active', 'paused', 'ended', 'rejected')),
  end_reason text,                                  -- 'budget' | 'time' | 'owner' | 'admin'
  payment_ref text,
  starts_at timestamptz,
  ends_at timestamptz,
  refunded_credits integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS pe_campaigns_status_idx ON public.pe_campaigns(status);
CREATE INDEX IF NOT EXISTS pe_campaigns_owner_idx ON public.pe_campaigns(owner_user_id);

-- One link per promoter per campaign ------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pe_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.pe_campaigns(id) ON DELETE CASCADE,
  promoter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  visits integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, promoter_id)
);
CREATE INDEX IF NOT EXISTS pe_links_promoter_idx ON public.pe_links(promoter_id);

-- Which promoter sent which signed-in customer (last link wins) ----------------------
CREATE TABLE IF NOT EXISTS public.pe_attributions (
  customer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  campaign_id uuid NOT NULL REFERENCES public.pe_campaigns(id) ON DELETE CASCADE,
  link_id uuid NOT NULL REFERENCES public.pe_links(id) ON DELETE CASCADE,
  promoter_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, campaign_id)
);

-- Rewards (the credit ledger for earned credits) -----------------------------------
CREATE TABLE IF NOT EXISTS public.pe_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES public.pe_campaigns(id) ON DELETE CASCADE,
  link_id uuid REFERENCES public.pe_links(id) ON DELETE SET NULL,
  promoter_id uuid NOT NULL,
  provider_id uuid NOT NULL,
  customer_id uuid NOT NULL,
  enquiry_id uuid REFERENCES public.pe_rewards(id) ON DELETE SET NULL,  -- for kind = 'customer'
  kind text NOT NULL CHECK (kind IN ('enquiry', 'customer')),
  credits integer NOT NULL CHECK (credits >= 0),
  status text NOT NULL CHECK (status IN ('pending', 'approved', 'flagged', 'rejected', 'reversed')),
  method text,                 -- message | call | whatsapp | other
  reason text,                 -- why flagged / rejected (code)
  approve_after timestamptz,
  provider_report text,
  sale_type text,
  sale_amount_ugx integer,
  receipt_url text,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (campaign_id, customer_id, kind)
);
CREATE INDEX IF NOT EXISTS pe_rewards_promoter_idx ON public.pe_rewards(promoter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS pe_rewards_campaign_idx ON public.pe_rewards(campaign_id, created_at DESC);
CREATE INDEX IF NOT EXISTS pe_rewards_status_idx ON public.pe_rewards(status);

-- Withdrawals of earned credits ------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pe_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  credits integer NOT NULL CHECK (credits > 0),
  method text NOT NULL CHECK (method IN ('mtn', 'airtel')),
  account text NOT NULL,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'paid', 'rejected')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS pe_withdrawals_user_idx ON public.pe_withdrawals(user_id, created_at DESC);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['pe_settings','pe_campaigns','pe_links','pe_attributions','pe_rewards','pe_withdrawals'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- Helpers
-- -----------------------------------------------------------------------------

-- Credits a campaign has promised (pending + approved + held for review)
CREATE OR REPLACE FUNCTION public.pe_committed(p_campaign uuid)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(SUM(credits), 0)::int FROM public.pe_rewards
   WHERE campaign_id = p_campaign AND status IN ('pending', 'approved', 'flagged');
$$;

-- Give unused reward credits back to the campaign owner as (spend-only) bought credits
CREATE OR REPLACE FUNCTION public.pe_refund(p_campaign uuid, p_credits integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN RETURN; END IF;
  SELECT owner_user_id INTO v_owner FROM public.pe_campaigns WHERE id = p_campaign;
  IF v_owner IS NULL THEN RETURN; END IF;
  INSERT INTO public.credit_wallets (user_id, balance) VALUES (v_owner, p_credits)
    ON CONFLICT (user_id) DO UPDATE SET balance = public.credit_wallets.balance + EXCLUDED.balance, updated_at = now();
  INSERT INTO public.credit_transactions (user_id, transaction_type, amount, reason, related_entity_type, related_entity_id)
    VALUES (v_owner, 'refund', p_credits, 'Unused Promote & Earn campaign budget', 'pe_campaign', p_campaign::text);
  UPDATE public.pe_campaigns SET refunded_credits = refunded_credits + p_credits, updated_at = now() WHERE id = p_campaign;
END $$;

-- End a campaign and refund whatever reward budget is not promised to anyone
CREATE OR REPLACE FUNCTION public.pe_close_campaign(p_campaign uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE c public.pe_campaigns;
BEGIN
  SELECT * INTO c FROM public.pe_campaigns WHERE id = p_campaign FOR UPDATE;
  IF NOT FOUND OR c.status NOT IN ('active', 'paused') THEN RETURN; END IF;
  UPDATE public.pe_campaigns
     SET status = 'ended', end_reason = p_reason, ends_at = LEAST(COALESCE(ends_at, now()), now()), updated_at = now()
   WHERE id = p_campaign;
  PERFORM public.pe_refund(p_campaign, c.pool_credits - public.pe_committed(p_campaign) - c.refunded_credits);
END $$;

-- Approve pending rewards whose 72-hour window has passed; end campaigns that ran out of time
CREATE OR REPLACE FUNCTION public.pe_settle()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record;
BEGIN
  UPDATE public.pe_rewards SET status = 'approved', decided_at = now()
   WHERE status = 'pending' AND approve_after IS NOT NULL AND approve_after <= now();
  FOR r IN SELECT id FROM public.pe_campaigns WHERE status IN ('active', 'paused') AND ends_at IS NOT NULL AND ends_at <= now() LOOP
    PERFORM public.pe_close_campaign(r.id, 'time');
  END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- A promoter link was opened (p_count = false when a guest signs in later and we only
-- attach them). Counts the visit; for a signed-in customer, records
-- that this promoter sent them (unless it is the promoter or the provider).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pe_visit(p_code text, p_customer uuid, p_count boolean DEFAULT true)
RETURNS TABLE (r_campaign_id uuid, r_service_id uuid, r_owner_id uuid, r_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE l public.pe_links; c public.pe_campaigns;
BEGIN
  SELECT * INTO l FROM public.pe_links WHERE code = p_code;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO c FROM public.pe_campaigns WHERE id = l.campaign_id;
  IF p_count THEN UPDATE public.pe_links SET visits = visits + 1 WHERE id = l.id; END IF;
  IF p_customer IS NOT NULL AND c.status = 'active'
     AND p_customer <> l.promoter_id AND p_customer <> c.owner_user_id THEN
    INSERT INTO public.pe_attributions (customer_id, campaign_id, link_id, promoter_id, created_at)
      VALUES (p_customer, c.id, l.id, l.promoter_id, now())
      ON CONFLICT (customer_id, campaign_id)
      DO UPDATE SET link_id = EXCLUDED.link_id, promoter_id = EXCLUDED.promoter_id, created_at = now();
  END IF;
  RETURN QUERY SELECT c.id, c.service_id, c.owner_user_id, c.status;
END $$;

-- -----------------------------------------------------------------------------
-- A signed-in customer contacted a provider (message / call / WhatsApp).
-- If a promoter sent them to one of that provider's live campaigns, record an
-- enquiry reward: pending (auto-approves later), held for review, or refused.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pe_record_enquiry(p_customer uuid, p_provider uuid, p_method text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.pe_settings;
  a public.pe_attributions;
  c public.pe_campaigns;
  v_status text := 'pending';
  v_reason text := NULL;
  v_credits integer;
  v_id uuid;
  v_new boolean;
  v_recent integer;
BEGIN
  IF p_customer IS NULL OR p_provider IS NULL OR p_customer = p_provider THEN RETURN NULL; END IF;
  SELECT * INTO s FROM public.pe_settings WHERE id = 1;
  IF NOT FOUND OR NOT s.enquiry_rewards THEN RETURN NULL; END IF;

  -- Most recent link this customer followed to one of the provider's live campaigns
  SELECT at.* INTO a
    FROM public.pe_attributions at
    JOIN public.pe_campaigns pc ON pc.id = at.campaign_id
   WHERE at.customer_id = p_customer
     AND pc.owner_user_id = p_provider
     AND pc.status = 'active'
     AND at.created_at > now() - make_interval(days => s.attribution_days)
   ORDER BY at.created_at DESC
   LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF EXISTS (SELECT 1 FROM public.pe_rewards WHERE campaign_id = a.campaign_id AND customer_id = p_customer AND kind = 'enquiry') THEN
    RETURN NULL;
  END IF;

  SELECT * INTO c FROM public.pe_campaigns WHERE id = a.campaign_id FOR UPDATE;
  v_credits := c.reward_per_enquiry;

  -- Already a customer before the promoter's link: no reward
  IF EXISTS (SELECT 1 FROM public.contact_logs cl WHERE cl.customer_id = p_customer AND cl.provider_id = p_provider AND cl.created_at < a.created_at)
     OR EXISTS (SELECT 1 FROM public.conversations cv WHERE cv.customer_id = p_customer AND cv.provider_id = p_provider AND cv.created_at < a.created_at) THEN
    v_status := 'rejected'; v_reason := 'already_customer'; v_credits := 0;
  ELSIF a.promoter_id = p_provider THEN
    v_status := 'rejected'; v_reason := 'self_referral'; v_credits := 0;
  END IF;

  -- Budget: never promise more than the funded pool
  IF v_status <> 'rejected' AND public.pe_committed(c.id) + v_credits > c.pool_credits THEN
    PERFORM public.pe_close_campaign(c.id, 'budget');
    RETURN NULL;
  END IF;

  -- Automatic fraud checks
  IF v_status = 'pending' AND s.auto_fraud THEN
    SELECT (u.created_at > now() - interval '24 hours') INTO v_new FROM auth.users u WHERE u.id = p_customer;
    SELECT COUNT(*) INTO v_recent FROM public.pe_rewards
      WHERE promoter_id = a.promoter_id AND kind = 'enquiry' AND created_at > now() - interval '30 minutes';
    IF COALESCE(v_new, false) THEN
      v_status := 'flagged'; v_reason := 'new_account';
    ELSIF v_recent >= 5 THEN
      v_status := 'flagged'; v_reason := 'burst';
    ELSIF EXISTS (
      -- the promoter and provider keep sending each other rewards
      SELECT 1 FROM public.pe_rewards r JOIN public.pe_campaigns rc ON rc.id = r.campaign_id
       WHERE r.promoter_id = p_provider AND rc.owner_user_id = a.promoter_id
         AND r.created_at > now() - interval '7 days'
       HAVING COUNT(*) >= 3
    ) THEN
      v_status := 'flagged'; v_reason := 'pair_pattern';
    END IF;
  END IF;

  INSERT INTO public.pe_rewards (campaign_id, link_id, promoter_id, provider_id, customer_id, kind, credits, status, method, reason, approve_after)
  VALUES (c.id, a.link_id, a.promoter_id, p_provider, p_customer, 'enquiry', v_credits, v_status, p_method, v_reason,
          CASE WHEN v_status = 'pending' THEN now() + make_interval(hours => s.approve_hours) END)
  ON CONFLICT (campaign_id, customer_id, kind) DO NOTHING
  RETURNING id INTO v_id;

  IF public.pe_committed(c.id) >= c.pool_credits THEN
    PERFORM public.pe_close_campaign(c.id, 'budget');
  END IF;
  RETURN v_id;
END $$;

-- -----------------------------------------------------------------------------
-- Provider confirms that an enquiry became a customer: pays the bonus.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pe_confirm_customer(
  p_provider uuid, p_enquiry uuid, p_sale_type text, p_amount integer, p_receipt text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.pe_settings; e public.pe_rewards; c public.pe_campaigns; v_id uuid;
BEGIN
  SELECT * INTO s FROM public.pe_settings WHERE id = 1;
  IF NOT s.customer_bonuses THEN RAISE EXCEPTION 'Customer bonuses are turned off'; END IF;
  SELECT * INTO e FROM public.pe_rewards WHERE id = p_enquiry AND kind = 'enquiry';
  IF NOT FOUND OR e.provider_id <> p_provider THEN RAISE EXCEPTION 'Enquiry not found'; END IF;
  IF e.status NOT IN ('pending', 'approved') THEN RAISE EXCEPTION 'This enquiry can''t be confirmed'; END IF;
  SELECT * INTO c FROM public.pe_campaigns WHERE id = e.campaign_id FOR UPDATE;
  IF c.bonus_per_customer <= 0 THEN RAISE EXCEPTION 'This campaign has no customer bonus'; END IF;
  IF c.status NOT IN ('active', 'paused') THEN RAISE EXCEPTION 'This campaign has ended'; END IF;
  IF public.pe_committed(c.id) + c.bonus_per_customer > c.pool_credits THEN RAISE EXCEPTION 'Not enough budget left for the bonus'; END IF;

  INSERT INTO public.pe_rewards (campaign_id, link_id, promoter_id, provider_id, customer_id, enquiry_id, kind, credits, status,
                                 sale_type, sale_amount_ugx, receipt_url, decided_by, decided_at)
  VALUES (c.id, e.link_id, e.promoter_id, e.provider_id, e.customer_id, e.id, 'customer', c.bonus_per_customer, 'approved',
          p_sale_type, p_amount, p_receipt, p_provider, now())
  ON CONFLICT (campaign_id, customer_id, kind) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Already confirmed'; END IF;

  -- Confirming a sale also confirms the enquiry
  UPDATE public.pe_rewards SET status = 'approved', decided_at = now() WHERE id = e.id AND status = 'pending';
  IF public.pe_committed(c.id) >= c.pool_credits THEN PERFORM public.pe_close_campaign(c.id, 'budget'); END IF;
  RETURN v_id;
END $$;

-- -----------------------------------------------------------------------------
-- Review decisions (admin), and provider reports
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pe_decide(p_reward uuid, p_approve boolean, p_admin uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.pe_rewards; c public.pe_campaigns;
BEGIN
  SELECT * INTO r FROM public.pe_rewards WHERE id = p_reward FOR UPDATE;
  IF NOT FOUND OR r.status NOT IN ('pending', 'flagged') THEN RAISE EXCEPTION 'Nothing to decide'; END IF;
  IF p_approve THEN
    UPDATE public.pe_rewards SET status = 'approved', decided_by = p_admin, decided_at = now() WHERE id = p_reward;
  ELSE
    UPDATE public.pe_rewards SET status = 'rejected', reason = COALESCE(p_reason, r.reason, 'admin'),
           decided_by = p_admin, decided_at = now() WHERE id = p_reward;
    SELECT * INTO c FROM public.pe_campaigns WHERE id = r.campaign_id;
    IF c.status = 'ended' THEN PERFORM public.pe_refund(c.id, r.credits); END IF;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.pe_report(p_provider uuid, p_reward uuid, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.pe_rewards;
BEGIN
  SELECT * INTO r FROM public.pe_rewards WHERE id = p_reward FOR UPDATE;
  IF NOT FOUND OR r.provider_id <> p_provider THEN RAISE EXCEPTION 'Enquiry not found'; END IF;
  IF r.status <> 'pending' OR r.approve_after <= now() THEN RAISE EXCEPTION 'The 72-hour window for this enquiry has passed'; END IF;
  UPDATE public.pe_rewards SET status = 'flagged', reason = 'provider_report', provider_report = left(p_note, 500) WHERE id = p_reward;
END $$;

-- -----------------------------------------------------------------------------
-- Earned-credit wallet
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.pe_balance(p_user uuid)
RETURNS TABLE (available integer, pending integer, paying_out integer, earned_total integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH r AS (
    SELECT COALESCE(SUM(credits) FILTER (WHERE status = 'approved'), 0) AS approved,
           COALESCE(SUM(credits) FILTER (WHERE status IN ('pending', 'flagged')), 0) AS pending
      FROM public.pe_rewards WHERE promoter_id = p_user
  ), w AS (
    SELECT COALESCE(SUM(credits) FILTER (WHERE status = 'processing'), 0) AS processing,
           COALESCE(SUM(credits) FILTER (WHERE status = 'paid'), 0) AS paid
      FROM public.pe_withdrawals WHERE user_id = p_user
  )
  SELECT (r.approved - w.processing - w.paid)::int, r.pending::int, w.processing::int, r.approved::int FROM r, w;
$$;

CREATE OR REPLACE FUNCTION public.pe_request_withdrawal(p_user uuid, p_credits integer, p_method text, p_account text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.pe_settings; v_avail integer; v_id uuid;
BEGIN
  -- one withdrawal at a time per user
  PERFORM pg_advisory_xact_lock(hashtext('pe_withdraw:' || p_user::text));
  SELECT * INTO s FROM public.pe_settings WHERE id = 1;
  IF p_credits < s.min_withdraw_credits THEN RAISE EXCEPTION 'The minimum is % credits', s.min_withdraw_credits; END IF;
  SELECT available INTO v_avail FROM public.pe_balance(p_user);
  IF p_credits > v_avail THEN RAISE EXCEPTION 'You only have % credits ready to withdraw', v_avail; END IF;
  INSERT INTO public.pe_withdrawals (user_id, credits, method, account) VALUES (p_user, p_credits, p_method, p_account)
    RETURNING id INTO v_id;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.pe_committed(uuid), public.pe_refund(uuid, integer), public.pe_close_campaign(uuid, text),
  public.pe_settle(), public.pe_visit(text, uuid, boolean), public.pe_record_enquiry(uuid, uuid, text),
  public.pe_confirm_customer(uuid, uuid, text, integer, text), public.pe_decide(uuid, boolean, uuid, text),
  public.pe_report(uuid, uuid, text), public.pe_balance(uuid), public.pe_request_withdrawal(uuid, integer, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pe_committed(uuid), public.pe_refund(uuid, integer), public.pe_close_campaign(uuid, text),
  public.pe_settle(), public.pe_visit(text, uuid, boolean), public.pe_record_enquiry(uuid, uuid, text),
  public.pe_confirm_customer(uuid, uuid, text, integer, text), public.pe_decide(uuid, boolean, uuid, text),
  public.pe_report(uuid, uuid, text), public.pe_balance(uuid), public.pe_request_withdrawal(uuid, integer, text, text)
  TO service_role;
