import { Check, Crown, Sparkles, Flame } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';
import { useSubscription } from '@/hooks/useSubscription';
import { PaymentTestModeBanner } from '@/components/PaymentTestModeBanner';

export default function Pricing() {
  const { openCheckout, loading } = usePaddleCheckout();
  const { isActive, isTrialing, trialDaysLeft } = useSubscription();

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <PaymentTestModeBanner />

      <header className="text-center space-y-2 pt-4">
        <p className="text-[10px] font-mono uppercase tracking-widest text-primary/70">Assinatura FX Kontrol</p>
        <h1 className="text-2xl font-bold text-foreground">Cobrança mensal, sem burocracia</h1>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          Design 3D e simulação são sempre livres. A assinatura desbloqueia criação com IA e disparo real.
        </p>
      </header>

      <div className="rounded-2xl border border-primary/30 bg-card/70 p-6 md:p-8 max-w-md mx-auto space-y-5" style={{ boxShadow: '0 0 40px hsl(32 100% 50% / 0.08)' }}>
        <div className="flex items-center gap-2">
          <div className="h-10 w-10 rounded-full flex items-center justify-center" style={{ background: 'hsl(32 100% 50% / 0.15)' }}>
            <Crown className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-foreground">Starter</h2>
            <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Operador único</p>
          </div>
        </div>

        <div className="flex items-baseline gap-2">
          <span className="text-4xl font-bold text-foreground">US$ 19,90</span>
          <span className="text-sm text-muted-foreground">/mês</span>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-mono uppercase tracking-widest" style={{ background: 'hsl(120 60% 40% / 0.15)', color: 'hsl(120 70% 55%)' }}>
          <Sparkles className="h-3 w-3" />
          14 dias grátis · cancele quando quiser
        </div>

        <ul className="space-y-2.5 text-sm text-foreground">
          {[
            'Editor 3D e simulação completos',
            'Criação com IA (SwarmGPT, AI Show Builder, Assistente FXK)',
            'Disparo real: Offline Fire, FXK16, Showven, Art-Net, FireOne',
            'FXK Relay Bridge e USB / BLE / Serial',
            'Suporte por e-mail',
          ].map(item => (
            <li key={item} className="flex items-start gap-2">
              <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        {isActive ? (
          <div className="space-y-2">
            <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-center">
              {isTrialing
                ? `Você está no teste grátis — restam ${trialDaysLeft} dia(s).`
                : 'Sua assinatura está ativa. Obrigado por apoiar o FX Kontrol.'}
            </div>
            <Button asChild variant="outline" className="w-full">
              <Link to="/billing">Gerenciar assinatura</Link>
            </Button>
          </div>
        ) : (
          <Button
            className="w-full gap-2"
            size="lg"
            disabled={loading}
            onClick={() => openCheckout({ priceId: 'starter_monthly' })}
          >
            <Flame className="h-4 w-4" />
            {loading ? 'Abrindo checkout…' : 'Começar teste grátis'}
          </Button>
        )}

        <p className="text-[10px] text-muted-foreground text-center leading-relaxed">
          Pagamento processado por Paddle (Merchant of Record). Após 14 dias, cobrança automática de US$ 19,90/mês.
          Cancele a qualquer momento em <Link to="/billing" className="underline">/billing</Link>.
        </p>
      </div>

      <div className="text-center text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 space-x-3 pb-4">
        <Link to="/terms" className="hover:text-primary">Termos</Link>
        <span>·</span>
        <Link to="/refund" className="hover:text-primary">Reembolso</Link>
        <span>·</span>
        <Link to="/privacy" className="hover:text-primary">Privacidade</Link>
      </div>
    </div>
  );
}
