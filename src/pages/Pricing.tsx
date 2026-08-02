import { Check, Crown, Sparkles, Flame, Zap, Building2, Coins } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';
import { useSubscription } from '@/hooks/useSubscription';
import { PaymentTestModeBanner } from '@/components/PaymentTestModeBanner';
import { Seo } from '@/components/Seo';

type PlanCard = {
  key: string;
  priceId: string;
  name: string;
  price: string;
  credits: string;
  icon: typeof Crown;
  features: string[];
  highlight?: boolean;
};

const PLANS: PlanCard[] = [
  {
    key: 'starter', priceId: 'starter_monthly', name: 'Starter', price: 'US$ 19,90', credits: '500 créditos IA/mês', icon: Crown,
    features: [
      'Editor 3D e simulação completos',
      '500 créditos IA/mês (Joi, SwarmGPT, AI Show Builder)',
      'Disparo real: Offline Fire, FXK16, Showven, Art-Net, FireOne',
      'FXK Relay Bridge · USB · BLE · Serial',
      '14 dias grátis',
    ],
  },
  {
    key: 'pro', priceId: 'pro_monthly', name: 'Pro', price: 'US$ 49,90', credits: '1.500 créditos IA/mês', icon: Zap, highlight: true,
    features: [
      'Tudo do Starter',
      '1.500 créditos IA/mês (3× o Starter)',
      'Prioridade em fila IA',
      'Coreografias avançadas (Grok, dossiê técnico)',
      'Suporte prioritário',
    ],
  },
  {
    key: 'business', priceId: 'business_monthly', name: 'Business', price: 'US$ 149,90', credits: '5.000 créditos IA/mês', icon: Building2,
    features: [
      'Tudo do Pro',
      '5.000 créditos IA/mês',
      'SSO e gestão de equipe',
      'Suporte dedicado por WhatsApp',
      'Contratos e NDA sob demanda',
    ],
  },
];

type PackCard = { priceId: string; credits: number; price: string; per: string };
const PACKS: PackCard[] = [
  { priceId: 'credits_500', credits: 500, price: 'US$ 19,90', per: 'US$ 0,040 / crédito' },
  { priceId: 'credits_1500', credits: 1500, price: 'US$ 49,90', per: 'US$ 0,033 / crédito' },
  { priceId: 'credits_5000', credits: 5000, price: 'US$ 149,90', per: 'US$ 0,030 / crédito' },
];

export default function Pricing() {
  const { openCheckout, loading } = usePaddleCheckout();
  const { subscription, isActive, isTrialing, trialDaysLeft } = useSubscription();
  const currentPriceId = subscription?.price_id;

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-10">
      <Seo
        path="/pricing"
        title="Planos e créditos — FX KONTROL"
        description="Compare os planos do FX KONTROL para design e controle de shows de drones e pirotecnia, com créditos de IA inclusos e opções para equipes profissionais."
      />
      <PaymentTestModeBanner />


      <header className="text-center space-y-2 pt-4">
        <p className="text-[10px] font-mono uppercase tracking-widest text-primary/70">Planos & créditos FX Kontrol</p>
        <h1 className="text-3xl font-bold text-foreground">Escolha um plano ou compre créditos IA</h1>
        <p className="text-sm text-muted-foreground max-w-2xl mx-auto">
          Design 3D e simulação são sempre livres. Créditos IA alimentam Joi, SwarmGPT, AI Show Builder e coreografia automática.
        </p>
        {isActive && (
          <div className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-mono uppercase tracking-widest mt-2" style={{ background: 'hsl(120 60% 40% / 0.15)', color: 'hsl(120 70% 55%)' }}>
            <Sparkles className="h-3 w-3" />
            {isTrialing ? `Teste grátis · ${trialDaysLeft} dia(s) restantes` : 'Assinatura ativa'}
          </div>
        )}
      </header>

      {/* Planos */}
      <section id="planos" className="space-y-4">
        <SectionTitle icon={Crown} title="Planos mensais" subtitle="Créditos IA renovam todo mês" />
        <div className="grid md:grid-cols-3 gap-4">
          {PLANS.map((plan) => {
            const Icon = plan.icon;
            const isCurrent = currentPriceId === plan.priceId && isActive;
            return (
              <div
                key={plan.key}
                className={`rounded-2xl border p-6 space-y-5 flex flex-col ${plan.highlight ? 'border-primary/50' : 'border-primary/20'} bg-card/70`}
                style={plan.highlight ? { boxShadow: '0 0 40px hsl(32 100% 50% / 0.12)' } : undefined}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-10 w-10 rounded-full flex items-center justify-center" style={{ background: 'hsl(32 100% 50% / 0.15)' }}>
                      <Icon className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-foreground">{plan.name}</h2>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">{plan.credits}</p>
                    </div>
                  </div>
                  {plan.highlight && (
                    <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-1 rounded-full" style={{ background: 'hsl(32 100% 50% / 0.15)', color: 'hsl(32 100% 60%)' }}>Popular</span>
                  )}
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-foreground">{plan.price}</span>
                  <span className="text-sm text-muted-foreground">/mês</span>
                </div>

                <ul className="space-y-2 text-sm text-foreground flex-1">
                  {plan.features.map(f => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {isCurrent ? (
                  <Button asChild variant="outline" className="w-full">
                    <Link to="/billing">Seu plano · Gerenciar</Link>
                  </Button>
                ) : (
                  <Button
                    className="w-full gap-2"
                    disabled={loading}
                    variant={plan.highlight ? 'default' : 'outline'}
                    onClick={() => openCheckout({ priceId: plan.priceId })}
                  >
                    <Flame className="h-4 w-4" />
                    {isActive ? 'Trocar de plano' : (plan.key === 'starter' ? 'Começar teste grátis' : 'Assinar')}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Pacotes de crédito */}
      <section id="creditos" className="space-y-4">
        <SectionTitle icon={Coins} title="Pacotes de créditos IA" subtitle="Compra única · não expiram · consumidos depois dos créditos mensais" />
        <div className="grid md:grid-cols-3 gap-4">
          {PACKS.map(pack => (
            <div key={pack.priceId} className="rounded-2xl border border-primary/20 bg-card/50 p-6 space-y-4 flex flex-col">
              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-full flex items-center justify-center" style={{ background: 'hsl(190 100% 50% / 0.12)' }}>
                  <Coins className="h-4 w-4" style={{ color: 'hsl(190 100% 60%)' }} />
                </div>
                <div>
                  <h3 className="text-base font-bold">{pack.credits.toLocaleString('pt-BR')} créditos</h3>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">{pack.per}</p>
                </div>
              </div>
              <div className="text-2xl font-bold text-foreground">{pack.price}</div>
              <p className="text-xs text-muted-foreground flex-1">Ideal quando o plano mensal já se esgotou e você precisa de mais uso pontual.</p>
              <Button
                variant="outline"
                className="w-full gap-2"
                disabled={loading}
                onClick={() => openCheckout({ priceId: pack.priceId })}
              >
                <Coins className="h-4 w-4" />
                Comprar
              </Button>
            </div>
          ))}
        </div>
      </section>

      <p className="text-[10px] text-muted-foreground text-center leading-relaxed max-w-xl mx-auto">
        Pagamento processado por Paddle (Merchant of Record). 1 crédito ≈ 1 mensagem para a Joi. Assinaturas renovam automaticamente; cancele a qualquer momento em <Link to="/billing" className="underline">/billing</Link>.
      </p>

      <div className="text-center text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 space-x-3">
        <Link to="/terms" className="hover:text-primary">Termos</Link>
        <span>·</span>
        <Link to="/refund" className="hover:text-primary">Reembolso</Link>
        <span>·</span>
        <Link to="/privacy" className="hover:text-primary">Privacidade</Link>
      </div>
    </div>
  );
}

function SectionTitle({ icon: Icon, title, subtitle }: { icon: typeof Crown; title: string; subtitle: string }) {
  return (
    <div className="flex items-end justify-between border-b border-primary/10 pb-2">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-primary" />
        <h2 className="text-base font-bold text-foreground tracking-wide">{title}</h2>
      </div>
      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest hidden sm:block">{subtitle}</p>
    </div>
  );
}
