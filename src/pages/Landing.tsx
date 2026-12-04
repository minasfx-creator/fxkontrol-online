import { Link, Navigate } from 'react-router-dom';
import {
  Check, Flame, Rocket, ShieldCheck, Cpu, Radio, Sparkles, ArrowRight,
  Clock, AlertTriangle, Timer, FileCheck2, Zap, Lock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Seo } from '@/components/Seo';
import { LeadCaptureForm } from '@/components/LeadCaptureForm';
import { useAuth } from '@/hooks/useAuth';
import { PLANS } from '@/lib/plansCatalog';
import fxkLogo from '@/assets/fxk-logo-tactical.png';
import minasfxLogo from '@/assets/minasfx-logo-tactical.png';

const PILLARS = [
  { icon: Rocket, title: 'Editor 3D & simulação', desc: 'Timeline com snapping, 1.100+ efeitos reais (Finale/FWsim) e render físico de shells, cometas, minas e drones.' },
  { icon: Radio, title: 'Hardware de verdade', desc: 'FXK16, FXK32Q, Showven, FireOne, Art-Net/DMX, USB, BLE e rádio — descoberta automática e link monitorado.' },
  { icon: ShieldCheck, title: 'Segurança primeiro', desc: 'E-STOP global, intertravamentos, black box com cadeia de hash e telemetria de impedância dos igniters.' },
  { icon: Cpu, title: 'IA operacional', desc: 'Joi, SwarmGPT e AI Show Builder criam e revisam coreografias com dossiê técnico exportável.' },
];

const PAINS = [
  { icon: Clock, pain: 'Dias montando cue sheet no Excel', gain: 'Timeline sincronizada ao áudio, com undo/redo e snapping por timestamp' },
  { icon: AlertTriangle, pain: 'Descobrir falha de igniter no campo', gain: 'Telemetria de impedância avisa o curto antes do disparo' },
  { icon: Timer, pain: 'Trocar de software pra cada controlador', gain: 'Um cockpit para Showven, FireOne, Art-Net/DMX, FXK16 e drones' },
  { icon: FileCheck2, pain: 'Justificar segurança sem registro', gain: 'Black box com cadeia de hash e dossiê técnico exportável em PDF' },
];

const STEPS = [
  { n: '01', t: 'Projete', d: 'Monte o show no editor 3D com efeitos reais e trilha sonora.' },
  { n: '02', t: 'Simule', d: 'Veja o resultado físico exato antes de comprar um único tubo.' },
  { n: '03', t: 'Dispare', d: 'Conecte o hardware, rode o preflight e opere com E-STOP sempre à mão.' },
];

const FAQ = [
  { q: 'Preciso de hardware para começar?', a: 'Não. O editor 3D e a simulação são livres desde o primeiro minuto. O hardware entra quando você quiser levar o show para o campo.' },
  { q: 'Funciona com meu controlador atual?', a: 'Sim. FXK16 e FXK32Q, Showven (Sparkular, cFlamer, Waveflamer), FireOne, Art-Net/sACN, DMX-USB, BLE e rádio. A descoberta é automática e o link é monitorado em tempo real.' },
  { q: 'É seguro operar disparo real?', a: 'A operação real só é liberada após os intertravamentos e o preflight passarem. E-STOP global fica visível o tempo todo e cada comando é registrado na black box com cadeia de hash.' },
  { q: 'Como funciona o teste grátis?', a: '14 dias com tudo liberado, sem compromisso. Você pode cancelar dentro do período e não é cobrado.' },
  { q: 'Posso cancelar quando quiser?', a: 'Sim, a assinatura é mensal e o cancelamento é imediato pelo portal de cobrança.' },
];

export default function Landing() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/editor" replace />;

  return (
    <div className="min-h-[100dvh] bg-background text-foreground overflow-x-hidden pb-20 sm:pb-0">
      <Seo
        path="/"
        title="FX KONTROL — Show control de pirotecnia e drones"
        description="Projete, simule e dispare shows de pirotecnia e drones com hardware real, segurança certificável e IA. 14 dias grátis, sem cartão."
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
          <a href="#como-funciona" className="hidden md:inline text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-primary px-3">Como funciona</a>
          <a href="#planos" className="hidden sm:inline text-xs font-mono uppercase tracking-widest text-muted-foreground hover:text-primary px-3">Planos</a>
          <Button asChild size="sm" variant="ghost"><Link to="/auth">Entrar</Link></Button>
          <Button asChild size="sm" className="gap-1"><Link to="/auth">Testar grátis</Link></Button>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative z-10 px-4 sm:px-8 pt-12 pb-10 text-center max-w-4xl mx-auto space-y-6">
        <p className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.25em] text-primary/80 border border-primary/25 rounded-full px-3 py-1">
          <Zap className="h-3 w-3" /> Mission-grade show control
        </p>
        <h1 className="text-3xl sm:text-5xl font-bold leading-tight">
          Do projeto ao disparo real <span className="text-primary">sem trocar de software</span>
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto">
          Projete em 3D, valide a segurança e opere pirotecnia e drones com hardware real —
          tudo num cockpit só. Simulação é sempre livre; a assinatura libera IA e disparo real.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Button asChild size="lg" className="gap-2 h-12 w-full sm:w-auto">
            <Link to="/auth"><Flame className="h-4 w-4" />Começar — 14 dias grátis</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="gap-2 h-12 w-full sm:w-auto">
            <a href="#planos">Ver planos <ArrowRight className="h-4 w-4" /></a>
          </Button>
        </div>
        <p className="text-[11px] text-muted-foreground/80 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-primary" />Sem cartão para simular</span>
          <span className="inline-flex items-center gap-1"><Check className="h-3 w-3 text-primary" />Cancele quando quiser</span>
          <span className="inline-flex items-center gap-1"><Lock className="h-3 w-3 text-primary" />Pagamento seguro via Paddle</span>
        </p>
      </section>

      {/* Prova / números do produto */}
      <section className="relative z-10 px-4 sm:px-8 pb-14 max-w-5xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { k: '1.100+', v: 'efeitos reais Finale/FWsim' },
            { k: '9', v: 'protocolos de hardware' },
            { k: '<50ms', v: 'latência alvo do E-STOP' },
            { k: '100%', v: 'dos comandos na black box' },
          ].map((s) => (
            <div key={s.k} className="rounded-xl border border-primary/15 bg-card/50 p-4 text-center">
              <p className="text-xl sm:text-2xl font-bold text-primary">{s.k}</p>
              <p className="text-[11px] text-muted-foreground leading-snug mt-1">{s.v}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Dor -> ganho */}
      <section className="relative z-10 px-4 sm:px-8 pb-16 max-w-5xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold">O que muda no seu próximo show</h2>
          <p className="text-sm text-muted-foreground">Menos planilha, menos improviso em campo, mais controle.</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {PAINS.map(({ icon: Icon, pain, gain }) => (
            <div key={pain} className="rounded-2xl border border-primary/15 bg-card/60 p-5 flex gap-4">
              <Icon className="h-5 w-5 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground line-through decoration-primary/40">{pain}</p>
                <p className="text-sm font-medium">{gain}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="relative z-10 px-4 sm:px-8 pb-16 max-w-5xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-primary/70">Como funciona</p>
          <h2 className="text-2xl sm:text-3xl font-bold">Três passos até o campo</h2>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          {STEPS.map((s) => (
            <div key={s.n} className="rounded-2xl border border-primary/15 bg-card/60 p-5 space-y-2">
              <span className="text-[11px] font-mono text-primary/70">{s.n}</span>
              <h3 className="text-base font-bold">{s.t}</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">{s.d}</p>
            </div>
          ))}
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
          <h2 className="text-2xl sm:text-3xl font-bold">Comece grátis. Pague quando o show for real.</h2>
          <p className="text-sm text-muted-foreground">14 dias liberados. Crie sua conta para finalizar a compra com segurança (Paddle).</p>
        </div>

        <div className="grid md:grid-cols-3 gap-4 items-start">
          {PLANS.map((plan) => {
            const Icon = plan.icon;
            return (
              <div
                key={plan.key}
                className={`rounded-2xl border p-6 space-y-5 flex flex-col ${plan.highlight ? 'border-primary/50 md:-mt-2 md:pb-8' : 'border-primary/20'} bg-card/70`}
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
                    <span className="text-[9px] font-mono uppercase tracking-widest px-2 py-1 rounded-full" style={{ background: 'hsl(32 100% 50% / 0.15)', color: 'hsl(32 100% 60%)' }}>Mais escolhido</span>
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

                <div className="space-y-2">
                  <Button asChild className="w-full gap-2 h-11" variant={plan.highlight ? 'default' : 'outline'}>
                    <Link to="/auth">
                      <Sparkles className="h-4 w-4" />
                      {plan.key === 'starter' ? 'Começar teste grátis' : `Testar ${plan.name} grátis`}
                    </Link>
                  </Button>
                  <p className="text-[10px] text-center text-muted-foreground/80">14 dias grátis · cancele quando quiser</p>
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Prefere créditos avulsos? Veja os pacotes em <Link to="/pricing" className="underline hover:text-primary">planos e créditos</Link>.
        </p>
      </section>

      {/* FAQ */}
      <section className="relative z-10 px-4 sm:px-8 pb-16 max-w-3xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold">Perguntas frequentes</h2>
        </div>
        <Accordion type="single" collapsible className="w-full">
          {FAQ.map((f, i) => (
            <AccordionItem key={f.q} value={`faq-${i}`} className="border-primary/15">
              <AccordionTrigger className="text-sm text-left">{f.q}</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground leading-relaxed">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* CTA final */}
      <section className="relative z-10 px-4 sm:px-8 pb-16 max-w-3xl mx-auto text-center space-y-5">
        <h2 className="text-2xl sm:text-3xl font-bold">Seu próximo show começa hoje</h2>
        <p className="text-sm text-muted-foreground">Crie a conta, monte o show em 3D e decida depois quando levar para o campo.</p>
        <Button asChild size="lg" className="gap-2 h-12">
          <Link to="/auth"><Flame className="h-4 w-4" />Criar conta e começar grátis</Link>
        </Button>
      </section>

      {/* Captura de leads */}
      <section id="contato" className="relative z-10 px-4 sm:px-8 pb-20 max-w-2xl mx-auto space-y-5">
        <div className="text-center space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold">Fale com a equipe</h2>
          <p className="text-sm text-muted-foreground">
            Deixe seu contato e receba uma demonstração guiada com o seu hardware.
          </p>
        </div>
        <LeadCaptureForm />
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

      {/* CTA fixo mobile */}
      <div className="sm:hidden fixed bottom-0 inset-x-0 z-20 border-t border-primary/20 bg-background/95 backdrop-blur px-4 py-3">
        <Button asChild size="lg" className="w-full gap-2 h-12">
          <Link to="/auth"><Flame className="h-4 w-4" />Começar — 14 dias grátis</Link>
        </Button>
      </div>
    </div>
  );
}
