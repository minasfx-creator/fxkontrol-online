import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { getPaddleEnvironment } from '@/lib/paddle';

export type SubscriptionRow = {
  id: string;
  user_id: string;
  paddle_subscription_id: string;
  paddle_customer_id: string;
  product_id: string;
  price_id: string;
  status: string;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean | null;
  environment: string;
  created_at: string | null;
  updated_at: string | null;
};

/**
 * Shared subscription cache.
 *
 * Antes cada componente que usava o hook (Billing, Pricing, TrialBanner,
 * SubscriptionGate, RequireSubscription...) abria a própria query + o próprio
 * canal realtime — 4+ requisições idênticas por navegação. Agora existe um
 * único fetch em voo, um único canal, e todos os assinantes compartilham o
 * mesmo estado.
 */
type SubState = { subscription: SubscriptionRow | null; loading: boolean };

const listeners = new Set<(s: SubState) => void>();
let cache: SubState = { subscription: null, loading: true };
let inflight: Promise<void> | null = null;
let channel: ReturnType<typeof supabase.channel> | null = null;
let channelUserId: string | null = null;

function emit(next: SubState) {
  cache = next;
  listeners.forEach((l) => l(next));
}

async function loadSubscription(userId: string | null, env: string) {
  if (!userId) {
    emit({ subscription: null, loading: false });
    return;
  }
  if (inflight) return inflight;
  emit({ ...cache, loading: true });
  inflight = (async () => {
    const { data } = await (supabase as any)
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .eq('environment', env)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    emit({ subscription: (data as SubscriptionRow | null) ?? null, loading: false });
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

export function useSubscription() {
  const { user } = useAuth();
  const [state, setState] = useState<SubState>(cache);

  const env = getPaddleEnvironment();
  const userId = user?.id ?? null;

  const refetch = useCallback(async () => {
    await loadSubscription(userId, env);
  }, [userId, env]);

  useEffect(() => {
    const listener = (s: SubState) => setState(s);
    listeners.add(listener);
    setState(cache);
    void loadSubscription(userId, env);
    return () => {
      listeners.delete(listener);
    };
  }, [userId, env]);

  useEffect(() => {
    if (!userId) return;
    // Um único canal realtime por usuário, compartilhado entre todos os hooks.
    if (channel && channelUserId === userId) return;
    if (channel) {
      supabase.removeChannel(channel);
      channel = null;
    }
    channelUserId = userId;
    channel = supabase
      .channel(`subs-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subscriptions', filter: `user_id=eq.${userId}` },
        () => void loadSubscription(userId, env),
      )
      .subscribe();
  }, [userId, env]);

  const { subscription, loading } = state;


  const now = Date.now();
  const endMs = subscription?.current_period_end ? new Date(subscription.current_period_end).getTime() : null;
  const withinPeriod = endMs === null || endMs > now;
  const status = subscription?.status ?? null;

  const isActive = !!subscription && withinPeriod && (
    status === 'active' ||
    status === 'trialing' ||
    status === 'past_due' ||
    status === 'canceled'
  );
  const isTrialing = status === 'trialing' && withinPeriod;
  const trialDaysLeft = isTrialing && endMs
    ? Math.max(0, Math.ceil((endMs - now) / 86400000))
    : 0;

  return {
    subscription,
    loading,
    isActive,
    isTrialing,
    trialDaysLeft,
    environment: env,
    refetch,
  };
}
