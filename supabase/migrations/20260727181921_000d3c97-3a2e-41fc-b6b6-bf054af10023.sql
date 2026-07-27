CREATE OR REPLACE FUNCTION public.sync_subscription_features()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_plan text := 'free'; v_active boolean;
BEGIN
  v_active := NEW.status IN ('active','trialing','past_due') AND (NEW.current_period_end IS NULL OR NEW.current_period_end > now());
  IF v_active THEN
    v_plan := CASE
      WHEN COALESCE(NEW.price_id,'') ILIKE '%enterprise%' OR COALESCE(NEW.product_id,'') ILIKE '%enterprise%' THEN 'enterprise'
      WHEN COALESCE(NEW.price_id,'') ILIKE '%starter%' OR COALESCE(NEW.product_id,'') ILIKE '%starter%' THEN 'starter'
      WHEN COALESCE(NEW.price_id,'') ILIKE '%free%' THEN 'free'
      ELSE 'pro' END;
  END IF;
  INSERT INTO public.subscription_features (user_id, plan_key, source, expires_at, synced_at)
  VALUES (NEW.user_id, v_plan, 'paddle:'||COALESCE(NEW.status,'unknown'), NEW.current_period_end, now())
  ON CONFLICT (user_id) DO UPDATE SET plan_key = EXCLUDED.plan_key, source = EXCLUDED.source, expires_at = EXCLUDED.expires_at, synced_at = now();
  RETURN NEW;
END;
$function$;

INSERT INTO public.entitlements (plan_key, display_name, features, limits)
VALUES ('starter', 'Starter', '{"ai_creation": true, "real_fire": true}'::jsonb, '{"projects": -1}'::jsonb)
ON CONFLICT (plan_key) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  features = EXCLUDED.features,
  limits = EXCLUDED.limits,
  updated_at = now();