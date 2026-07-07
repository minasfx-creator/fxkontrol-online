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

  return (
    <div className="flex items-center gap-2">
      {/* Safety State */}
      <div className={cn(
        'flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono font-bold tracking-wider',
        safetyConfig.bg
      )}>
        {safetyState === 'ARMED' || safetyState === 'FIRING' ? (
          <Shield className={cn('w-3.5 h-3.5 animate-pulse', safetyConfig.color)} />
        ) : safetyState === 'LOCKED' ? (
          <Lock className={cn('w-3.5 h-3.5', safetyConfig.color)} />
        ) : (
          <Shield className={cn('w-3.5 h-3.5', safetyConfig.color)} />
        )}
        <span className={safetyConfig.color}>{safetyConfig.label}</span>
      </div>

      {/* Verification Level */}
      <div className={cn(
        'flex items-center gap-1.5 px-2 py-1 rounded-md border text-[10px] font-mono font-bold tracking-wider',
        verifyConfig.bg
      )}>
        <verifyConfig.icon className={cn('w-3.5 h-3.5', verifyConfig.color)} />
        <span className={verifyConfig.color}>{passed}/{total}</span>
        <span className={cn('opacity-80', verifyConfig.color)}>{verifyConfig.label}</span>
      </div>
    </div>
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
