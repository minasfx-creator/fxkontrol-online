import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Crown, ExternalLink, Sparkles, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useSubscription } from '@/hooks/useSubscription';
import { PaymentTestModeBanner } from '@/components/PaymentTestModeBanner';
import { toast } from 'sonner';

export default function Billing() {
  const { subscription, isActive, isTrialing, trialDaysLeft, environment, loading, refetch } = useSubscription();
  const [portalLoading, setPortalLoading] = useState(false);
  const [params] = useSearchParams();

  useEffect(() => {
    if (params.get('checkout') === 'success') {
      toast.success('Checkout concluído! Assinatura sincronizando…');
      const t = setInterval(refetch, 2500);
      const stop = setTimeout(() => clearInterval(t), 30000);
      return () => { clearInterval(t); clearTimeout(stop); };
    }
  }, [params, refetch]);

  const openPortal = async () => {
    setPortalLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('customer-portal', {
        body: { environment },
      });
      if (error) throw error;
      const url = data?.subscriptionUrls?.[0]?.cancelSubscription
        || data?.subscriptionUrls?.[0]?.updateSubscriptionPaymentMethod
        || data?.overviewUrl;
      if (url) window.open(url, '_blank', 'noopener,noreferrer');
      else toast.error('Portal indisponível');
    } catch (e) {
      console.error(e);
      toast.error('Não foi possível abrir o portal. Tente novamente.');
    } finally {
      setPortalLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <PaymentTestModeBanner />

      <header className="pt-4">
        <h1 className="text-lg font-bold text-foreground tracking-wide">ASSINATURA</h1>
        <p className="text-xs text-muted-foreground font-mono">Status · Cobrança · Cancelamento</p>
      </header>

      {loading ? (
        <div className="rounded-xl border p-6 flex items-center justify-center">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : !subscription ? (
        <div className="rounded-xl border border-primary/20 bg-card/60 p-6 space-y-3 text-center">
          <AlertCircle className="h-8 w-8 mx-auto text-primary/70" />
          <h2 className="text-sm font-bold">Você ainda não tem uma assinatura</h2>
          <p className="text-xs text-muted-foreground">Assine o Starter para desbloquear criação com IA e disparo real.</p>
          <Button asChild className="gap-2">
            <Link to="/pricing"><Crown className="h-3.5 w-3.5" /> Ver planos</Link>
          </Button>
        </div>
      ) : (
        <div className="rounded-xl border border-primary/20 bg-card/60 p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Crown className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold text-foreground">FX Kontrol Starter</h2>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">US$ 19,90 / mês</p>
            </div>
            <StatusBadge status={subscription.status} active={isActive} />
          </div>

          {isTrialing && (
            <div className="rounded-lg p-3 flex items-center gap-2 text-xs" style={{ background: 'hsl(120 60% 40% / 0.1)', color: 'hsl(120 70% 60%)' }}>
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Teste grátis ativo — restam <strong>{trialDaysLeft}</strong> dia(s). Depois, cobrança automática.</span>
            </div>
          )}

          {subscription.cancel_at_period_end && (
            <div className="rounded-lg p-3 flex items-center gap-2 text-xs" style={{ background: 'hsl(0 60% 40% / 0.1)', color: 'hsl(0 70% 65%)' }}>
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>Cancelamento agendado. Acesso mantido até o fim do período pago.</span>
            </div>
          )}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <Row label="Status" value={subscription.status} />
            <Row label="Ambiente" value={environment === 'sandbox' ? 'Teste' : 'Produção'} />
            <Row label="Início do período" value={fmt(subscription.current_period_start)} />
            <Row label="Próxima cobrança" value={fmt(subscription.current_period_end)} />
          </dl>

          <div className="flex flex-wrap gap-2 pt-2">
            <Button onClick={openPortal} disabled={portalLoading} className="gap-2" size="sm">
              <ExternalLink className="h-3.5 w-3.5" />
              {portalLoading ? 'Abrindo…' : 'Gerenciar assinatura'}
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/pricing">Ver plano</Link>
            </Button>
          </div>
        </div>
      )}

      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 text-center space-x-3 pt-2">
        <Link to="/terms" className="hover:text-primary">Termos</Link>
        <span>·</span>
        <Link to="/refund" className="hover:text-primary">Reembolso</Link>
        <span>·</span>
        <Link to="/privacy" className="hover:text-primary">Privacidade</Link>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-mono text-foreground/90 text-right">{value}</dd>
    </>
  );
}

function StatusBadge({ status, active }: { status: string; active: boolean }) {
  const color = active ? 'hsl(120 70% 45%)' : 'hsl(0 70% 55%)';
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-mono uppercase tracking-widest" style={{ background: `${color.replace(')', ' / 0.15)')}`, color }}>
      <CheckCircle2 className="h-2.5 w-2.5" />
      {status}
    </span>
  );
}

function fmt(iso: string | null) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return iso;
  }
}
