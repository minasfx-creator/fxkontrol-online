import { useEffect, useRef, useState } from 'react';
import { Coins, Sparkles, Check, Zap, ArrowRight, ShieldCheck, Loader2, AlertTriangle, X } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { usePaddleCheckout } from '@/hooks/usePaddleCheckout';
import { useAiCredits } from '@/hooks/useAiCredits';
import { useAuth } from '@/hooks/useAuth';
import { PaymentTestModeBanner } from '@/components/PaymentTestModeBanner';
import { Seo } from '@/components/Seo';

type Pack = {
  priceId: string;
  credits: number;
  price: string;
  per: string;
  blurb: string;
  highlight?: boolean;
  badge?: string;
};

const PACKS: Pack[] = [
  {
    priceId: 'credits_500',
    credits: 500,
    price: 'US$ 19,90',
    per: 'US$ 0,040 / crédito',
    blurb: 'Para um show pontual: briefing técnico, ajustes de coreografia e revisões com a Joi.',
  },
  {
    priceId: 'credits_1500',
    credits: 1500,
    price: 'US$ 49,90',
    per: 'US$ 0,033 / crédito',
    blurb: 'Temporada de eventos: SwarmGPT, AI Show Builder e iterações longas sem interrupção.',
    highlight: true,
    badge: 'Mais escolhido',
  },
  {
    priceId: 'credits_5000',
    credits: 5000,
    price: 'US$ 149,90',
    per: 'US$ 0,030 / crédito',
    blurb: 'Operação contínua e equipe: melhor custo por crédito para produção em escala.',
    badge: 'Melhor custo',
  },
];

const USES = [
  'Joi — assistente técnica e dossiê de show',
  'SwarmGPT — formações e texto em drones',
  'AI Show Builder — geração e extensão de ShowPlan',
  'Coreografia automática e validação de cues',
];

type ReturnState = 'idle' | 'pending' | 'confirmed' | 'timeout' | 'canceled';

const CONFIRM_TIMEOUT_MS = 90_000;
const POLL_INTERVAL_MS = 3_000;

export default function AiCredits() {
  const { openCheckout, loading } = usePaddleCheckout();
  const { user } = useAuth();
  const { total, monthlyRemaining, packBalance, loading: creditsLoading, refetch } = useAiCredits();
  const [searchParams, setSearchParams] = useSearchParams();

  const [returnState, setReturnState] = useState<ReturnState>('idle');
  const [creditsAdded, setCreditsAdded] = useState(0);
  const baselineRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);

  // Lê o retorno do Paddle (?checkout=success|cancel) e limpa a URL.
  useEffect(() => {
    const checkout = searchParams.get('checkout');
    if (!checkout) return;

    if (checkout === 'success') {
      setReturnState('pending');
      baselineRef.current = null;
      startedAtRef.current = Date.now();
      setCreditsAdded(0);
    } else if (checkout === 'cancel' || checkout === 'canceled') {
      setReturnState('canceled');
      toast.info('Compra cancelada. Nenhuma cobrança foi feita.');
    }

    const next = new URLSearchParams(searchParams);
    next.delete('checkout');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  // Aguarda a confirmação do pagamento (webhook) e atualiza o saldo.
  useEffect(() => {
    if (returnState !== 'pending') return;
    if (creditsLoading) return;

    if (baselineRef.current === null) {
      baselineRef.current = packBalance;
      return;
    }

    if (packBalance > baselineRef.current) {
      const added = packBalance - baselineRef.current;
      setCreditsAdded(added);
      setReturnState('confirmed');
      toast.success(`Compra confirmada · +${added.toLocaleString('pt-BR')} créditos`);
      return;
    }

    if (Date.now() - startedAtRef.current > CONFIRM_TIMEOUT_MS) {
      setReturnState('timeout');
      return;
    }

    const t = window.setTimeout(() => { refetch(); }, POLL_INTERVAL_MS);
    return () => window.clearTimeout(t);
  }, [returnState, creditsLoading, packBalance, refetch]);

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-14 px-4">
      <Seo
        path="/ai-credits"
        title="Créditos de IA — FX KONTROL"
        description="Compre pacotes de créditos de IA (500, 1.500 ou 5.000) para briefings técnicos, coreografia assistida e revisões de show no FX KONTROL."
      />
      <PaymentTestModeBanner />


      {returnState !== 'idle' && (
        <div
          role="status"
          aria-live="polite"
          className={`relative mx-auto max-w-2xl mt-4 rounded-2xl border p-4 pr-10 flex items-start gap-3 ${
            returnState === 'confirmed'
              ? 'border-[hsl(150_70%_45%/0.5)] bg-[hsl(150_70%_45%/0.08)]'
              : returnState === 'pending'
                ? 'border-primary/40 bg-primary/5'
                : 'border-[hsl(38_92%_55%/0.5)] bg-[hsl(38_92%_55%/0.08)]'
          }`}
        >
          {returnState === 'pending' && <Loader2 className="h-4 w-4 mt-0.5 animate-spin text-primary shrink-0" />}
          {returnState === 'confirmed' && <Check className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'hsl(150 70% 55%)' }} />}
          {(returnState === 'timeout' || returnState === 'canceled') && (
            <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'hsl(38 92% 60%)' }} />
          )}

          <div className="space-y-1 text-sm">
            {returnState === 'pending' && (
              <>
                <p className="font-bold text-foreground">Confirmando seu pagamento…</p>
                <p className="text-xs text-muted-foreground">
                  Já recebemos o retorno do checkout. Os créditos entram na conta assim que o pagamento é confirmado — normalmente em alguns segundos.
                </p>
              </>
            )}
            {returnState === 'confirmed' && (
              <>
                <p className="font-bold text-foreground">
                  Compra confirmada · +{creditsAdded.toLocaleString('pt-BR')} créditos
                </p>
                <p className="text-xs text-muted-foreground">
                  Saldo atualizado: {total.toLocaleString('pt-BR')} créditos disponíveis. O recibo foi enviado para o seu e-mail.
                </p>
              </>
            )}
            {returnState === 'timeout' && (
              <>
                <p className="font-bold text-foreground">Ainda não confirmamos os créditos</p>
                <p className="text-xs text-muted-foreground">
                  O pagamento pode estar em processamento. Atualize o saldo em instantes; se persistir, verifique o faturamento.
                </p>
                <div className="flex gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-[36px]"
                    onClick={() => {
                      baselineRef.current = null;
                      startedAtRef.current = Date.now();
                      setReturnState('pending');
                      refetch();
                    }}
                  >
                    Atualizar saldo
                  </Button>
                  <Button asChild size="sm" variant="ghost" className="min-h-[36px]">
                    <Link to="/billing">Ver faturamento</Link>
                  </Button>
                </div>
              </>
            )}
            {returnState === 'canceled' && (
              <>
                <p className="font-bold text-foreground">Compra cancelada</p>
                <p className="text-xs text-muted-foreground">Nenhuma cobrança foi realizada. Você pode escolher outro pacote abaixo.</p>
              </>
            )}
          </div>

          <button
            type="button"
            aria-label="Fechar aviso"
            onClick={() => setReturnState('idle')}
            className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <header className="text-center space-y-3 pt-6">
        <p className="text-[10px] font-mono uppercase tracking-widest text-primary/70">FX Kontrol · Inteligência artificial</p>
        <h1 className="text-ds-h2 md:text-ds-h1 font-bold text-foreground">Créditos de IA</h1>
        <p className="text-sm text-muted-foreground max-w-2xl mx-auto">
          Compre créditos avulsos para continuar usando a IA quando o saldo mensal do seu plano acabar.
          Pacotes não expiram e são consumidos somente após os créditos mensais.
        </p>
      </header>

      {user && !creditsLoading && (
        <section
          aria-label="Saldo atual de créditos"
          className="mx-auto max-w-2xl rounded-2xl border border-primary/20 bg-card/60 p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full flex items-center justify-center" style={{ background: 'hsl(190 100% 50% / 0.12)' }}>
              <Sparkles className="h-4 w-4" style={{ color: 'hsl(190 100% 60%)' }} />
            </div>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Saldo disponível</p>
              <p className="text-xl font-bold text-foreground">{total.toLocaleString('pt-BR')} créditos</p>
            </div>
          </div>
          <div className="text-[11px] font-mono text-muted-foreground space-y-0.5 text-right">
            <p>Mensal restante: {monthlyRemaining.toLocaleString('pt-BR')}</p>
            <p>Pacotes: {packBalance.toLocaleString('pt-BR')}</p>
          </div>
        </section>
      )}

      <section aria-label="Pacotes de créditos" className="space-y-4">
        <div className="flex items-end justify-between border-b border-primary/10 pb-2">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-primary" />
            <h2 className="text-base font-bold text-foreground tracking-wide">Pacotes avulsos</h2>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest hidden sm:block">
            Compra única · não expiram
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {PACKS.map((pack) => (
            <div
              key={pack.priceId}
              className={`relative rounded-2xl border p-6 space-y-4 flex flex-col bg-card/50 ${
                pack.highlight ? 'border-primary/60 shadow-[0_0_28px_hsl(190_70%_58%/0.15)]' : 'border-primary/20'
              }`}
            >
              {pack.badge && (
                <span className="absolute -top-2.5 left-6 rounded-full px-2.5 py-0.5 text-[9px] font-mono uppercase tracking-widest bg-primary text-primary-foreground">
                  {pack.badge}
                </span>
              )}

              <div className="flex items-center gap-2">
                <div className="h-9 w-9 rounded-full flex items-center justify-center" style={{ background: 'hsl(190 100% 50% / 0.12)' }}>
                  <Coins className="h-4 w-4" style={{ color: 'hsl(190 100% 60%)' }} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    {pack.credits.toLocaleString('pt-BR')} créditos
                  </h3>
                  <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">{pack.per}</p>
                </div>
              </div>

              <div className="text-3xl font-bold text-foreground">{pack.price}</div>
              <p className="text-xs text-muted-foreground flex-1">{pack.blurb}</p>

              <Button
                className="w-full gap-2 min-h-[44px]"
                variant={pack.highlight ? 'default' : 'outline'}
                disabled={loading}
                aria-label={`Comprar pacote de ${pack.credits} créditos por ${pack.price}`}
                onClick={() =>
                  openCheckout({
                    priceId: pack.priceId,
                    successUrl: `${window.location.origin}/ai-credits?checkout=success`,
                  })
                }
              >
                <Zap className="h-4 w-4" />
                Comprar {pack.credits.toLocaleString('pt-BR')} créditos
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-primary/15 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-bold text-foreground">Onde os créditos são usados</h2>
          <ul className="space-y-2">
            {USES.map((u) => (
              <li key={u} className="flex items-start gap-2 text-xs text-muted-foreground">
                <Check className="h-3.5 w-3.5 text-primary mt-0.5 shrink-0" />
                {u}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-primary/15 bg-card/40 p-6 space-y-3">
          <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            Como funciona a cobrança
          </h2>
          <ul className="space-y-2 text-xs text-muted-foreground">
            <li>1 crédito ≈ 1 mensagem de IA.</li>
            <li>Os créditos mensais do plano são consumidos primeiro; os pacotes entram depois.</li>
            <li>Pacotes são compra única e não expiram.</li>
            <li>Pagamento processado por Paddle (Merchant of Record).</li>
          </ul>
          <Button asChild variant="ghost" className="gap-2 px-0 text-primary">
            <Link to="/pricing#planos">
              Ver planos mensais <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </section>

      {!user && (
        <p className="text-center text-xs text-muted-foreground">
          <Link to="/auth" className="underline text-primary">Faça login</Link> para concluir a compra e receber os créditos na sua conta.
        </p>
      )}

      <div className="text-center text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 space-x-3">
        <Link to="/billing" className="hover:text-primary">Faturamento</Link>
        <span>·</span>
        <Link to="/terms" className="hover:text-primary">Termos</Link>
        <span>·</span>
        <Link to="/refund" className="hover:text-primary">Reembolso</Link>
        <span>·</span>
        <Link to="/privacy" className="hover:text-primary">Privacidade</Link>
      </div>
    </div>
  );
}
