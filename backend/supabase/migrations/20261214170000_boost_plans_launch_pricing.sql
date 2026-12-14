-- Launch pricing for individual service boosts (boost_type = 'boost_profile').
-- Quick 1 day · 2 credits, Weekly 7 days · 10, Premium 14 days · 20, Monthly 30 days · 35.
-- Adds a short description per plan; retires the old 3-day plan. Boosts already running are not affected.

ALTER TABLE public.boost_pricing ADD COLUMN IF NOT EXISTS description text;

INSERT INTO public.boost_pricing (boost_type, label, description, credits_required, duration_hours, sort_order, active) VALUES
  ('boost_profile', 'Quick Boost',   'Temporary visibility boost',              2,  24,  1, true),
  ('boost_profile', 'Weekly Boost',  'Priority visibility in relevant services', 10, 168, 2, true),
  ('boost_profile', 'Premium Boost', 'Higher placement and repeated exposure',  20, 336, 3, true),
  ('boost_profile', 'Monthly Boost', 'Sustained visibility throughout the month', 35, 720, 4, true)
ON CONFLICT (boost_type, duration_hours) DO UPDATE
  SET label = EXCLUDED.label,
      description = EXCLUDED.description,
      credits_required = EXCLUDED.credits_required,
      sort_order = EXCLUDED.sort_order,
      active = true;

UPDATE public.boost_pricing
   SET active = false
 WHERE boost_type = 'boost_profile'
   AND duration_hours NOT IN (24, 168, 336, 720);
