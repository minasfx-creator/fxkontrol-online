import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { getPaddleEnvironment } from '@/lib/paddle';

export type AiCreditBalance = {
  plan_key: string;
  monthly_included: number;
  monthly_used: number;
  pack_balance: number;
  period_end: string | null;
};

export function useAiCredits() {
  const { user } = useAuth();
  const [balance, setBalance] = useState<AiCreditBalance | null>(null);
  const [loading, setLoading] = useState(true);
  const env = getPaddleEnvironment();

  const refetch = useCallback(async () => {
    if (!user) { setBalance(null); setLoading(false); return; }
    const { data } = await (supabase as any)
      .from('ai_credit_balances')
      .select('plan_key, monthly_included, monthly_used, pack_balance, period_end')
      .eq('user_id', user.id)
      .eq('environment', env)
      .maybeSingle();
    setBalance((data as AiCreditBalance | null) ?? {
      plan_key: 'none', monthly_included: 0, monthly_used: 0, pack_balance: 0, period_end: null,
    });
    setLoading(false);
  }, [user, env]);

  useEffect(() => { refetch(); }, [refetch]);

  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`aicredits-${user.id}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'ai_credit_balances',
        filter: `user_id=eq.${user.id}`,
      }, () => refetch())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user, refetch]);

  const monthlyRemaining = Math.max((balance?.monthly_included ?? 0) - (balance?.monthly_used ?? 0), 0);
  const packBalance = balance?.pack_balance ?? 0;
  const total = monthlyRemaining + packBalance;

  return { balance, loading, monthlyRemaining, packBalance, total, planKey: balance?.plan_key ?? 'none', environment: env, refetch };
}
