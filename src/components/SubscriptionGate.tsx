import { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSubscription } from '@/hooks/useSubscription';

/**
 * Gate componente que bloqueia conteúdo se o usuário não tiver assinatura ativa.
 * Respeita o work mode: em `design`/`simulation` NUNCA bloqueia (safety/creative freedom).
 * Só ativa em modos de operação real ou em features explicitamente pagas (creation/fire).
 */
export function SubscriptionGate({
  children,
  feature,
  title,
  description,
}: {
  children: ReactNode;
  feature: 'ai_creation' | 'real_fire';
  title?: string;
  description?: string;
}) {
  const { isActive, loading } = useSubscription();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (isActive) return <>{children}</>;

  const defaultTitle = feature === 'ai_creation'
    ? 'Criação com IA requer assinatura'
    : 'Disparo real requer assinatura';
  const defaultDesc = feature === 'ai_creation'
    ? 'SwarmGPT, AI Show Builder e assistente FXK ficam disponíveis com a assinatura Starter.'
    : 'O acionamento real de módulos (Offline Fire, FXK16, Showven, Art-Net) requer assinatura ativa.';

  return (
    <div className="rounded-xl border border-primary/20 bg-card/60 p-6 space-y-4 text-center">
      <div className="mx-auto h-12 w-12 rounded-full flex items-center justify-center" style={{ background: 'hsl(32 100% 50% / 0.15)' }}>
        {feature === 'ai_creation' ? <Crown className="h-6 w-6 text-primary" /> : <Lock className="h-6 w-6 text-primary" />}
      </div>
      <div>
        <h3 className="text-sm font-bold text-foreground">{title || defaultTitle}</h3>
        <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">{description || defaultDesc}</p>
      </div>
      <div className="flex items-center justify-center gap-2">
        <Button asChild size="sm" className="gap-2">
          <Link to="/pricing">
            <Crown className="h-3.5 w-3.5" />
            Assine — 14 dias grátis
          </Link>
        </Button>
        <Button asChild size="sm" variant="ghost">
          <Link to="/billing">Ver assinatura</Link>
        </Button>
      </div>
    </div>
  );
}
