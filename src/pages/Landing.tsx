import { Link, Navigate } from 'react-router-dom';
import { Check, Flame, Rocket, ShieldCheck, Cpu, Radio, Sparkles, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Seo } from '@/components/Seo';
import { useAuth } from '@/hooks/useAuth';
import { PLANS } from '@/lib/plansCatalog';
import fxkLogo from '@/assets/fxk-logo-tactical.png';
import minasfxLogo from '@/assets/minasfx-logo-tactical.png';

const PILLARS = [
  { icon: Rocket, title: 'Editor 3D & simulação', desc: 'Timeline com snapping, biblioteca com 1.100+ efeitos reais (Finale/FWsim) e render físico de shells, cometas, minas e drones.' },
  { icon: Radio, title: 'Hardware de verdade', desc: 'FXK16, FXK32Q, Showven, FireOne, Art-Net/DMX, USB, BLE e rádio — descoberta automática e link monitorado.' },
  { icon: ShieldCheck, title: 'Segurança primeiro', desc: 'E-STOP global, intertravamentos, black box com cadeia de hash e telemetria de impedância dos igniters.' },
  { icon: Cpu, title: 'IA operacional', desc: 'Joi, SwarmGPT e AI Show Builder criam e revisam coreografias com dossiê técnico exportável.' },
];

export default function Landing() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/editor" replace />;

  return (
    <div className="min-h-[100dvh] bg-background text-foreground overflow-x-hidden">
      <Seo
        path="/"
        title="FX KONTROL — Show control de pirotecnia e drones"
        description="Projete, simule e opere shows de pirotecnia e drones com hardware real, segurança certificável e IA. Comece com 14 dias grátis."
      />

      {/* Ambient */}
      <div aria-hidden className="fixed inset-0 pointer-events-none">
        <div className="absolute top-[-25%] left-[-15%] w-[70%] h-[60%] rounded-full blur-[130px]" style={{ background: 'hsl(32 100% 50% / 0.07)' }} />
        <div className="absolute bottom-[-25%] right-[-15%] w-[60%] h-[55%] rounded-full blur-[120px]" style={{ background: 'hsl(190 90% 55% / 0.05)' }} />
        <div className="absolute inset-0 opacity-[0.025]" style={{
          backgroundImage: 'linear-gradient(hsl(32 100% 50% / 0.5) 1px, transparent 1px), linear-gradient(90deg, hsl(32 100% 50% / 0.5) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
        }} />
      </div>

      {/* Nav */}
      <header className="relative z-10 flex items-center justify-between px-4 sm:px-8 h-16 border-b border-primary/10">
        <div className="flex items-center gap-2">
          <img src={fxkLogo} alt="FX Kontrol" className="h-8 w-8 object-contain" />
          <span className="font-bold tracking-[0.18em] text-sm uppercase">FX Kontrol</span>
        </div>
        <nav className="flex items-center gap-2">
          <a href="#planos" className="hidden sm:inline text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-primary px-3">Planos</a>
          <Button asChild size="sm" variant="outline"><Link to="/auth">Entrar</Link></Button>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative z-10 px-4 sm:px-8 pt-14 pb-16 text-center max-w-4xl mx-auto space-y-6">
        <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-primary/70">Mission-grade show control</p>
        <h1 className="text-3xl sm:text-5xl font-bold leading-tight">
          Projete, simule e dispare shows de pirotecnia e drones
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto">
          Um único cockpit para design 3D, verificação de segurança e operação em campo com hardware real.
          Simulação é sempre livre — a assinatura libera IA e disparo real.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Button asChild size="lg" className="gap-2 h-12">
            <Link to="/auth"><Flame className="h-4 w-4" />Começar — 14 dias grátis</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="gap-2 h-12">
            <a href="#planos">Ver planos <ArrowRight className="h-4 w-4" /></a>
          </Button>
        </div>
      </section>

      {/* Pilares */}
      <section className="relative z-10 px-4 sm:px-8 pb-16 max-w-6xl mx-auto grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {PILLARS.map(({ icon: Icon, title, desc }) => (
          <article key={title} className="rounded-2xl border border-primary/15 bg-card/60 p-5 space-y-3">
            <div className="h-10 w-10 rounded-full flex items-center justify-center" style={{ background: 'hsl(32 100% 50% / 0.14)' }}>
              <Icon className="h-5 w-5 text-primary" />
            </div>
            <h2 className="text-sm font-bold">{title}</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">{desc}</p>
          </article>
        ))}
      </section>

      {/* Planos */}
      <section id="planos" className="relative z-10 px-4 sm:px-8 pb-16 max-w-6xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-primary/70">Planos</p>
          <h2 className="text-2xl sm:text-3xl font-bold">Escolha o plano e comece hoje</h2>
          <p className="text-sm text-muted-foreground">Crie sua conta para finalizar a compra com segurança (Paddle).</p>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          {PLANS.map((plan) => {
            const Icon = plan.icon;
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
                      <h3 className="text-lg font-bold">{plan.name}</h3>
                      <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">{plan.credits}</p>
                    </div>
                  </div>
                  {plan.highlight && (
                    <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-1 rounded-full" style={{ background: 'hsl(32 100% 50% / 0.15)', color: 'hsl(32 100% 60%)' }}>Popular</span>
                  )}
                </div>

                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-bold">{plan.price}</span>
                  <span className="text-sm text-muted-foreground">/mês</span>
                </div>

                <ul className="space-y-2 text-sm flex-1">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <Button asChild className="w-full gap-2" variant={plan.highlight ? 'default' : 'outline'}>
                  <Link to="/auth">
                    <Sparkles className="h-4 w-4" />
                    {plan.key === 'starter' ? 'Começar teste grátis' : 'Assinar'}
                  </Link>
                </Button>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Prefere créditos avulsos? Veja os pacotes em <Link to="/pricing" className="underline hover:text-primary">planos e créditos</Link>.
        </p>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-primary/10 px-4 sm:px-8 py-8 text-center space-y-3">
        <img src={minasfxLogo} alt="Minas FX" className="h-6 object-contain mx-auto opacity-30" />
        <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/60 space-x-3">
          <Link to="/terms" className="hover:text-primary">Termos</Link>
          <span>·</span>
          <Link to="/refund" className="hover:text-primary">Reembolso</Link>
          <span>·</span>
          <Link to="/privacy" className="hover:text-primary">Privacidade</Link>
        </div>
      </footer>
    </div>
  );
}
