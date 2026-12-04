import { ReactNode } from 'react';
import { useSubscription } from '@/hooks/useSubscription';
import { SubscriptionGate } from '@/components/SubscriptionGate';

/**
 * Route wrapper que exige assinatura ativa (Starter). Usado em disparadores reais.
 * Design/simulation não devem ser envolvidos por este guard — respeita a regra core
 * de que nunca há bloqueio em modo criativo.
 */
export function RequireSubscription({ feature, children }: { feature: 'ai_creation' | 'real_fire'; children: ReactNode }) {
  const { isActive, loading } = useSubscription();
  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (isActive) return <>{children}</>;
  return (
    <div className="max-w-2xl mx-auto p-6">
      <SubscriptionGate feature={feature}>{null}</SubscriptionGate>
    </div>
  );
}
