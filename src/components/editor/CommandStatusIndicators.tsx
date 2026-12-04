/**
 * CommandStatusIndicators — Global safety state + verification level indicators
 * Displayed across all CommandCenter consoles for persistent situational awareness.
 * Includes tooltips per chip + clickable legend dialog with meaning & actions.
 */
import { useEffect, useState } from 'react';
import { useVerificationStore } from '@/core/verification/useVerificationStore';
import { safetyStateMachine } from '@/core/safety/SafetyStateMachine';
import { cn } from '@/lib/utils';
import { Shield, CheckCircle2, XOctagon, AlertTriangle, Lock, HelpCircle, Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from '@/components/ui/dialog';

/** ─── Reference data: status meaning + operator actions ───────────── */
const SAFETY_LEGEND: Record<string, { label: string; meaning: string; actions: string[] }> = {
  IDLE: { label: 'IDLE', meaning: 'Sistema em repouso, sem intertravamentos ativos.', actions: ['Executar preflight', 'Travar console para operação'] },
  LOCKED: { label: 'LOCKED', meaning: 'Console travado. Comandos físicos exigem destravar.', actions: ['Destravar via key/PIN', 'Revisar checklist antes de ARM'] },
  ARMED: { label: 'ARMED', meaning: 'Barramento energizado. FIRE liberado.', actions: ['DISARM imediato se dúvida', 'Confirmar zona de exclusão'] },
  FIRING: { label: 'FIRING', meaning: 'Disparos em execução.', actions: ['E-STOP se anomalia', 'Monitorar continuity e telemetria'] },
  COOLDOWN: { label: 'COOLDOWN', meaning: 'Janela pós-fogo. Reenergização bloqueada.', actions: ['Aguardar contador', 'Registrar ocorrências no diário'] },
  SAFE: { label: 'SAFE', meaning: 'Barramento desenergizado, seguro para aproximação.', actions: ['Autorizar acesso ao campo', 'Retomar inspeção física'] },
};

const VERIFY_LEGEND: Record<string, { label: string; meaning: string; actions: string[] }> = {
  READY_FOR_FIELD: { label: 'FIELD', meaning: 'Todos os checks aprovados para operação em campo real.', actions: ['Prosseguir com autorização de disparo'] },
  READY_FOR_EXPORT: { label: 'EXPORT', meaning: 'Aprovado para exportar pacote (Finale/Skybrush/CSV).', actions: ['Exportar showplan', 'Assinar manifest'] },
  READY_FOR_SIMULATION: { label: 'SIM', meaning: 'Liberado apenas para simulação/preview.', actions: ['Rodar dry-run', 'Resolver pendências para liberar campo'] },
  BLOCKED: { label: 'BLOCKED', meaning: 'Um ou mais checks críticos falharam.', actions: ['Abrir /command/verification', 'Corrigir issues error-severity'] },
};

/** Compact inline indicators for top bars */
export function StatusChips() {
  const { level, result, runVerification } = useVerificationStore();
  const safetyState = safetyStateMachine.state;

  useEffect(() => { runVerification(); }, [runVerification]);

  const safetyConfig = {
    IDLE: { color: 'text-muted-foreground/60', bg: 'bg-muted/20 border-border/20', label: 'IDLE' },
    LOCKED: { color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20', label: 'LOCKED' },
    ARMED: { color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20', label: 'ARMED' },
    FIRING: { color: 'text-red-400', bg: 'bg-red-500/15 border-red-500/30', label: 'FIRING' },
    COOLDOWN: { color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20', label: 'COOLDOWN' },
    SAFE: { color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20', label: 'SAFE' },
  }[safetyState] ?? { color: 'text-muted-foreground', bg: 'bg-muted/20 border-border/20', label: safetyState };

  const verifyConfig = {
    READY_FOR_FIELD: { color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/20', icon: CheckCircle2, label: 'FIELD' },
    READY_FOR_EXPORT: { color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20', icon: CheckCircle2, label: 'EXPORT' },
    READY_FOR_SIMULATION: { color: 'text-cyan-400', bg: 'bg-cyan-500/10 border-cyan-500/20', icon: AlertTriangle, label: 'SIM' },
    BLOCKED: { color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20', icon: XOctagon, label: 'BLOCKED' },
  }[level] ?? { color: 'text-muted-foreground', bg: 'bg-muted/20 border-border/20', icon: XOctagon, label: level };

  const passed = result?.checks.filter(c => c.passed).length ?? 0;
  const total = result?.checks.length ?? 0;

  const safetyMeta = SAFETY_LEGEND[safetyState] ?? { label: safetyState, meaning: 'Estado não catalogado.', actions: [] };
  const verifyMeta = VERIFY_LEGEND[level] ?? { label: level, meaning: 'Nível não catalogado.', actions: [] };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex items-center gap-2">
        {/* Safety State */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Estado de segurança: ${safetyConfig.label}`}
              className={cn(
                'flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono font-bold tracking-wider transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                safetyConfig.bg
              )}
            >
              {safetyState === 'ARMED' || safetyState === 'FIRING' ? (
                <Shield className={cn('w-3.5 h-3.5 animate-pulse', safetyConfig.color)} />
              ) : safetyState === 'LOCKED' ? (
                <Lock className={cn('w-3.5 h-3.5', safetyConfig.color)} />
              ) : (
                <Shield className={cn('w-3.5 h-3.5', safetyConfig.color)} />
              )}
              <span className={safetyConfig.color}>{safetyConfig.label}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="max-w-[280px]">
            <div className="space-y-1.5">
              <div className="font-bold text-[11px] font-mono tracking-wider">SAFETY · {safetyMeta.label}</div>
              <div className="text-[11px] text-muted-foreground">{safetyMeta.meaning}</div>
              {safetyMeta.actions.length > 0 && (
                <ul className="text-[10px] mt-1 pl-3 list-disc space-y-0.5">
                  {safetyMeta.actions.map(a => <li key={a}>{a}</li>)}
                </ul>
              )}
            </div>
          </TooltipContent>
        </Tooltip>

        {/* Verification Level */}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Verificação: ${verifyMeta.label} ${passed} de ${total} checks`}
              className={cn(
                'flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono font-bold tracking-wider transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                verifyConfig.bg
              )}
            >
              <verifyConfig.icon className={cn('w-3.5 h-3.5', verifyConfig.color)} />
              <span className={verifyConfig.color}>{passed}/{total}</span>
              <span className={cn('opacity-80', verifyConfig.color)}>{verifyConfig.label}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="max-w-[280px]">
            <div className="space-y-1.5">
              <div className="font-bold text-[11px] font-mono tracking-wider">VERIFICATION · {verifyMeta.label}</div>
              <div className="text-[11px] text-muted-foreground">{verifyMeta.meaning}</div>
              <div className="text-[10px] font-mono text-muted-foreground">{passed}/{total} checks aprovados</div>
              {verifyMeta.actions.length > 0 && (
                <ul className="text-[10px] mt-1 pl-3 list-disc space-y-0.5">
                  {verifyMeta.actions.map(a => <li key={a}>{a}</li>)}
                </ul>
              )}
            </div>
          </TooltipContent>
        </Tooltip>

        {/* Legend trigger */}
        <StatusLegendButton />
      </div>
    </TooltipProvider>
  );
}

/** Clickable legend — opens dialog explaining every chip state. */
export function StatusLegendButton() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>
            <DialogTrigger asChild>
              <button
                type="button"
                aria-label="Abrir legenda dos chips de estado"
                className="flex items-center gap-1 px-1.5 py-1 rounded-md border border-border/30 text-muted-foreground hover:text-foreground hover:bg-foreground/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span className="text-[10px] font-mono tracking-wider">LEGEND</span>
              </button>
            </DialogTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">Legenda dos chips (significado + ações)</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-mono tracking-wider flex items-center gap-2">
            <Info className="w-4 h-4 text-primary" /> LEGENDA · CHIPS DE ESTADO
          </DialogTitle>
          <DialogDescription>
            Referência canônica de cada estado exibido no cockpit /command. Cada chip mostra significado atual e ações operacionais associadas.
          </DialogDescription>
        </DialogHeader>

        <section className="mt-4 space-y-3">
          <h3 className="text-[11px] font-mono font-bold tracking-[0.2em] text-muted-foreground">SAFETY STATE</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.entries(SAFETY_LEGEND).map(([k, v]) => (
              <div key={k} className="rounded-md border border-border/30 bg-muted/10 p-3 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Shield className="w-3.5 h-3.5 text-primary" />
                  <span className="font-mono font-bold text-[11px] tracking-wider">{v.label}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">{v.meaning}</p>
                {v.actions.length > 0 && (
                  <ul className="text-[10px] pl-4 list-disc space-y-0.5 text-foreground/80">
                    {v.actions.map(a => <li key={a}>{a}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-5 space-y-3">
          <h3 className="text-[11px] font-mono font-bold tracking-[0.2em] text-muted-foreground">VERIFICATION LEVEL</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.entries(VERIFY_LEGEND).map(([k, v]) => (
              <div key={k} className="rounded-md border border-border/30 bg-muted/10 p-3 space-y-1.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                  <span className="font-mono font-bold text-[11px] tracking-wider">{v.label}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">{v.meaning}</p>
                {v.actions.length > 0 && (
                  <ul className="text-[10px] pl-4 list-disc space-y-0.5 text-foreground/80">
                    {v.actions.map(a => <li key={a}>{a}</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>

        <p className="mt-5 text-[10px] text-muted-foreground font-mono">
          Chips são apenas leitura. Ações de campo (ARM/FIRE/E-STOP) sempre passam por uiCommandGateway + Hold-to-Confirm.
        </p>
      </DialogContent>
    </Dialog>
  );
}

/** Sidebar footer widget — more detailed */
export function SidebarStatusWidget({ collapsed }: { collapsed: boolean }) {
  const { level, result, runVerification } = useVerificationStore();
  const safetyState = safetyStateMachine.state;

  useEffect(() => { runVerification(); }, [runVerification]);

  const isHot = safetyState === 'ARMED' || safetyState === 'FIRING';
  const passed = result?.checks.filter(c => c.passed).length ?? 0;
  const total = result?.checks.length ?? 0;

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-1.5 py-2">
        <div className={cn(
          'w-2.5 h-2.5 rounded-full',
          isHot ? 'bg-destructive animate-pulse' :
          safetyState === 'LOCKED' ? 'bg-amber-400' :
          safetyState === 'SAFE' ? 'bg-emerald-400' :
          'bg-muted-foreground/30'
        )} style={isHot ? { boxShadow: '0 0 8px hsl(var(--destructive))' } : undefined} />
        <div className={cn(
          'w-2.5 h-2.5 rounded-full',
          level === 'READY_FOR_FIELD' ? 'bg-emerald-400' :
          level === 'BLOCKED' ? 'bg-red-400' :
          'bg-amber-400'
        )} />
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {/* Safety */}
      <div className={cn(
        'flex items-center gap-2 px-3 py-2 rounded-lg border transition-all duration-300',
        isHot ? 'danger-stripe border-destructive/40' : 'border-border/20'
      )} style={{
        background: isHot ? 'hsl(var(--destructive) / 0.1)' : 'hsl(var(--muted) / 0.15)',
      }}>
        <Shield className={cn('h-3.5 w-3.5 shrink-0', isHot ? 'text-destructive animate-pulse' : 'text-muted-foreground')} />
        <div className="flex-1 min-w-0">
          <span className={cn(
            'text-[9px] font-bold font-mono tracking-[0.12em]',
            isHot ? 'text-destructive' : 'text-foreground/80'
          )}>
            {isHot ? `${safetyState} // HOT` : `SAFETY: ${safetyState}`}
          </span>
        </div>
      </div>

      {/* Verification */}
      <div className={cn(
        'flex items-center gap-2 px-3 py-2 rounded-lg border transition-all duration-300',
        level === 'READY_FOR_FIELD' ? 'border-emerald-500/30' :
        level === 'BLOCKED' ? 'border-red-500/30' :
        'border-amber-500/20'
      )} style={{
        background: level === 'READY_FOR_FIELD' ? 'hsl(142 76% 36% / 0.08)' :
                    level === 'BLOCKED' ? 'hsl(0 84% 60% / 0.08)' :
                    'hsl(45 90% 50% / 0.06)',
      }}>
        {level === 'READY_FOR_FIELD' ? (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
        ) : level === 'BLOCKED' ? (
          <XOctagon className="h-3.5 w-3.5 shrink-0 text-red-400" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        )}
        <span className={cn(
          'text-[9px] font-bold font-mono tracking-[0.12em]',
          level === 'READY_FOR_FIELD' ? 'text-emerald-400' :
          level === 'BLOCKED' ? 'text-red-400' :
          'text-amber-400'
        )}>
          {passed}/{total} CHECKS · {level.replace(/_/g, ' ')}
        </span>
      </div>
    </div>
  );
}
