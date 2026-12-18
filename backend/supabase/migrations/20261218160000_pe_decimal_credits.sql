-- =============================================================================
-- Promote & Earn: credits with one decimal place (0.1 credit = UGX 100), so a
-- provider can pay any reward per enquiry from UGX 100, in steps of UGX 100.
-- Run after 20261218120000_promote_and_earn.sql. Safe to run more than once.
-- =============================================================================

ALTER TABLE public.pe_campaigns
  ALTER COLUMN pool_credits TYPE numeric(12,1),
  ALTER COLUMN fee_credits TYPE numeric(12,1),
  ALTER COLUMN reward_per_enquiry TYPE numeric(12,1),
  ALTER COLUMN bonus_per_customer TYPE numeric(12,1),
  ALTER COLUMN refunded_credits TYPE numeric(12,1);
ALTER TABLE public.pe_rewards ALTER COLUMN credits TYPE numeric(12,1);
ALTER TABLE public.pe_withdrawals ALTER COLUMN credits TYPE numeric(12,1);

-- Reward per enquiry: UGX 100 (0.1 credit) up to UGX 10,000 (10 credits)
ALTER TABLE public.pe_campaigns DROP CONSTRAINT IF EXISTS pe_campaigns_reward_per_enquiry_check;
ALTER TABLE public.pe_campaigns ADD CONSTRAINT pe_campaigns_reward_per_enquiry_check CHECK (reward_per_enquiry BETWEEN 0.1 AND 10);

-- Functions whose argument or result types change are dropped and recreated
DROP FUNCTION IF EXISTS public.pe_committed(uuid);
DROP FUNCTION IF EXISTS public.pe_balance(uuid);
DROP FUNCTION IF EXISTS public.pe_refund(uuid, integer);
DROP FUNCTION IF EXISTS public.pe_refund(uuid, numeric);
DROP FUNCTION IF EXISTS public.pe_request_withdrawal(uuid, integer, text, text);
DROP FUNCTION IF EXISTS public.pe_request_withdrawal(uuid, numeric, text, text);

CREATE OR REPLACE FUNCTION public.pe_committed(p_campaign uuid)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(SUM(credits), 0) FROM public.pe_rewards
   WHERE campaign_id = p_campaign AND status IN ('pending', 'approved', 'flagged');
$$;

-- Unused reward credits go back as bought credits. Those are whole credits, so a part
-- credit is rounded up in the provider's favour (Tuungane covers at most UGX 900).
CREATE OR REPLACE FUNCTION public.pe_refund(p_campaign uuid, p_credits numeric)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid; v_whole integer;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 THEN RETURN; END IF;
  SELECT owner_user_id INTO v_owner FROM public.pe_campaigns WHERE id = p_campaign;
  IF v_owner IS NULL THEN RETURN; END IF;
  v_whole := CEIL(p_credits)::int;
  INSERT INTO public.credit_wallets (user_id, balance) VALUES (v_owner, v_whole)
    ON CONFLICT (user_id) DO UPDATE SET balance = public.credit_wallets.balance + EXCLUDED.balance, updated_at = now();
  INSERT INTO public.credit_transactions (user_id, transaction_type, amount, reason, related_entity_type, related_entity_id)
    VALUES (v_owner, 'refund', v_whole, 'Unused Promote & Earn campaign budget', 'pe_campaign', p_campaign::text);
  UPDATE public.pe_campaigns SET refunded_credits = refunded_credits + p_credits, updated_at = now() WHERE id = p_campaign;
END $$;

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


CREATE OR REPLACE FUNCTION public.pe_record_enquiry(p_customer uuid, p_provider uuid, p_method text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.pe_settings;
  a public.pe_attributions;
  c public.pe_campaigns;
  v_status text := 'pending';
  v_reason text := NULL;
  v_credits numeric(12,1);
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


CREATE OR REPLACE FUNCTION public.pe_balance(p_user uuid)
RETURNS TABLE (available numeric, pending numeric, paying_out numeric, earned_total numeric)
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
  SELECT r.approved - w.processing - w.paid, r.pending, w.processing, r.approved FROM r, w;
$$;

CREATE OR REPLACE FUNCTION public.pe_request_withdrawal(p_user uuid, p_credits numeric, p_method text, p_account text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.pe_settings; v_avail numeric; v_id uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('pe_withdraw:' || p_user::text));
  SELECT * INTO s FROM public.pe_settings WHERE id = 1;
  p_credits := ROUND(p_credits, 1);
  IF p_credits < s.min_withdraw_credits THEN RAISE EXCEPTION 'The minimum is % credits', s.min_withdraw_credits; END IF;
  SELECT available INTO v_avail FROM public.pe_balance(p_user);
  IF p_credits > v_avail THEN RAISE EXCEPTION 'You only have % credits ready to withdraw', v_avail; END IF;
  INSERT INTO public.pe_withdrawals (user_id, credits, method, account) VALUES (p_user, p_credits, p_method, p_account)
    RETURNING id INTO v_id;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.pe_committed(uuid), public.pe_refund(uuid, numeric), public.pe_close_campaign(uuid, text),
  public.pe_record_enquiry(uuid, uuid, text), public.pe_balance(uuid), public.pe_request_withdrawal(uuid, numeric, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pe_committed(uuid), public.pe_refund(uuid, numeric), public.pe_close_campaign(uuid, text),
  public.pe_record_enquiry(uuid, uuid, text), public.pe_balance(uuid), public.pe_request_withdrawal(uuid, numeric, text, text)
  TO service_role;
