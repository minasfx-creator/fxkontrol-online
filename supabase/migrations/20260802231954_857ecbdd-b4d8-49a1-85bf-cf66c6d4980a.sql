INSERT INTO public.ai_credit_balances (user_id, environment, plan_key, monthly_included, monthly_used, pack_balance, period_end)
SELECT DISTINCT ON (s.user_id, s.environment)
  s.user_id,
  s.environment,
  CASE
    WHEN s.price_id LIKE 'business%' THEN 'business'
    WHEN s.price_id LIKE 'pro%' THEN 'pro'
    ELSE 'starter'
  END,
  CASE
    WHEN s.price_id LIKE 'business%' THEN 5000
    WHEN s.price_id LIKE 'pro%' THEN 1500
    ELSE 500
  END,
  0, 0,
  COALESCE(s.current_period_end, now() + interval '1 month')
FROM public.subscriptions s
WHERE s.status IN ('active','trialing')
  AND (s.current_period_end IS NULL OR s.current_period_end > now())
ORDER BY s.user_id, s.environment, s.created_at DESC
ON CONFLICT (user_id, environment) DO UPDATE
SET plan_key = EXCLUDED.plan_key,
    monthly_included = GREATEST(public.ai_credit_balances.monthly_included, EXCLUDED.monthly_included),
    period_end = COALESCE(public.ai_credit_balances.period_end, EXCLUDED.period_end),
    updated_at = now();