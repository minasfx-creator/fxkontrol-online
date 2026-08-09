DO $$
DECLARE uid uuid := '692618b8-9f9b-468b-8d78-6793d3ffdb2f';
BEGIN
  PERFORM public.ensure_ai_credit_balance(uid, 'sandbox');
  PERFORM public.ensure_ai_credit_balance(uid, 'live');
  UPDATE public.ai_credit_balances
     SET plan_key='enterprise', monthly_included=100000000, monthly_used=0,
         pack_balance=100000000, period_end=now() + interval '10 years', updated_at=now()
   WHERE user_id = uid;
END $$;