-- Balances table
CREATE TABLE public.ai_credit_balances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  environment text NOT NULL DEFAULT 'sandbox',
  plan_key text NOT NULL DEFAULT 'none',
  monthly_included integer NOT NULL DEFAULT 0,
  monthly_used integer NOT NULL DEFAULT 0,
  pack_balance integer NOT NULL DEFAULT 0,
  period_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, environment)
);

GRANT SELECT ON public.ai_credit_balances TO authenticated;
GRANT ALL ON public.ai_credit_balances TO service_role;
ALTER TABLE public.ai_credit_balances ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own_balance_select" ON public.ai_credit_balances
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "service_manage_balances" ON public.ai_credit_balances
  FOR ALL USING (auth.role() = 'service_role');

CREATE TRIGGER ai_credit_balances_updated_at
  BEFORE UPDATE ON public.ai_credit_balances
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Ledger table (audit)
CREATE TABLE public.ai_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  environment text NOT NULL DEFAULT 'sandbox',
  kind text NOT NULL, -- purchase | consume | monthly_reset | plan_grant | manual
  delta integer NOT NULL, -- positive credit, negative consume
  source_ref text,        -- price_id, subscription_id, etc
  balance_after integer,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.ai_credit_ledger TO authenticated;
GRANT ALL ON public.ai_credit_ledger TO service_role;
ALTER TABLE public.ai_credit_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own_ledger_select" ON public.ai_credit_ledger
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "service_manage_ledger" ON public.ai_credit_ledger
  FOR ALL USING (auth.role() = 'service_role');

CREATE INDEX idx_ai_credit_ledger_user ON public.ai_credit_ledger(user_id, created_at DESC);

-- Ensure a balance row exists for a user+env
CREATE OR REPLACE FUNCTION public.ensure_ai_credit_balance(uid uuid, env text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.ai_credit_balances(user_id, environment)
  VALUES (uid, env)
  ON CONFLICT (user_id, environment) DO NOTHING;
END;
$$;

-- Consume 1 credit (monthly first, then pack). Returns json {allowed, monthly_remaining, pack_balance}.
CREATE OR REPLACE FUNCTION public.consume_ai_credit(uid uuid, env text, amount integer DEFAULT 1)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bal public.ai_credit_balances%ROWTYPE;
  monthly_left integer;
  from_monthly integer := 0;
  from_pack integer := 0;
  need integer := amount;
  new_monthly_used integer;
  new_pack integer;
BEGIN
  PERFORM public.ensure_ai_credit_balance(uid, env);

  SELECT * INTO bal FROM public.ai_credit_balances
    WHERE user_id = uid AND environment = env FOR UPDATE;

  -- Monthly reset if period expired
  IF bal.period_end IS NOT NULL AND bal.period_end < now() THEN
    bal.monthly_used := 0;
    bal.period_end := bal.period_end + interval '1 month';
    INSERT INTO public.ai_credit_ledger(user_id, environment, kind, delta, balance_after, metadata)
    VALUES (uid, env, 'monthly_reset', 0, bal.monthly_included + bal.pack_balance,
            jsonb_build_object('new_period_end', bal.period_end));
  END IF;

  monthly_left := GREATEST(bal.monthly_included - bal.monthly_used, 0);

  IF monthly_left >= need THEN
    from_monthly := need;
    need := 0;
  ELSE
    from_monthly := monthly_left;
    need := need - monthly_left;
  END IF;

  IF need > 0 AND bal.pack_balance >= need THEN
    from_pack := need;
    need := 0;
  END IF;

  IF need > 0 THEN
    RETURN jsonb_build_object(
      'allowed', false,
      'monthly_remaining', monthly_left,
      'pack_balance', bal.pack_balance,
      'plan_key', bal.plan_key
    );
  END IF;

  new_monthly_used := bal.monthly_used + from_monthly;
  new_pack := bal.pack_balance - from_pack;

  UPDATE public.ai_credit_balances
     SET monthly_used = new_monthly_used,
         pack_balance = new_pack,
         period_end = bal.period_end,
         updated_at = now()
   WHERE user_id = uid AND environment = env;

  INSERT INTO public.ai_credit_ledger(user_id, environment, kind, delta, balance_after, metadata)
  VALUES (uid, env, 'consume', -amount,
          (bal.monthly_included - new_monthly_used) + new_pack,
          jsonb_build_object('from_monthly', from_monthly, 'from_pack', from_pack));

  RETURN jsonb_build_object(
    'allowed', true,
    'monthly_remaining', bal.monthly_included - new_monthly_used,
    'pack_balance', new_pack,
    'plan_key', bal.plan_key
  );
END;
$$;

-- Grant monthly allowance from a subscription plan
CREATE OR REPLACE FUNCTION public.grant_plan_credits(
  uid uuid, env text, p_plan_key text, p_monthly_included integer, p_period_end timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.ensure_ai_credit_balance(uid, env);

  UPDATE public.ai_credit_balances
     SET plan_key = p_plan_key,
         monthly_included = p_monthly_included,
         monthly_used = 0,
         period_end = COALESCE(p_period_end, now() + interval '1 month'),
         updated_at = now()
   WHERE user_id = uid AND environment = env;

  INSERT INTO public.ai_credit_ledger(user_id, environment, kind, delta, source_ref, balance_after, metadata)
  VALUES (uid, env, 'plan_grant', p_monthly_included, p_plan_key,
          p_monthly_included,
          jsonb_build_object('period_end', p_period_end));
END;
$$;

-- Credit a purchased pack
CREATE OR REPLACE FUNCTION public.credit_ai_pack(
  uid uuid, env text, p_amount integer, p_source_ref text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_bal integer;
BEGIN
  PERFORM public.ensure_ai_credit_balance(uid, env);

  UPDATE public.ai_credit_balances
     SET pack_balance = pack_balance + p_amount,
         updated_at = now()
   WHERE user_id = uid AND environment = env
   RETURNING pack_balance INTO new_bal;

  INSERT INTO public.ai_credit_ledger(user_id, environment, kind, delta, source_ref, balance_after)
  VALUES (uid, env, 'purchase', p_amount, p_source_ref, new_bal);
END;
$$;

GRANT EXECUTE ON FUNCTION public.consume_ai_credit(uuid, text, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ensure_ai_credit_balance(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.grant_plan_credits(uuid, text, text, integer, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.credit_ai_pack(uuid, text, integer, text) TO service_role;