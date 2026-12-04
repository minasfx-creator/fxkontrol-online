/**
 * IgniterTelemetryPanel — telemetria de impedância em tempo real com
 * alertas ANTECIPADOS de curto, para uso no PWA de campo (/offline-fire).
 * Read-only: nunca arma, nunca dispara.
 */
import { useEffect, useRef } from 'react';
import { Activity, AlertTriangle, Pause, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useIgniterTelemetry } from '@/hooks/useIgniterTelemetry';
import type { ImpedanceAnalysis, ImpedanceRisk } from '@/lib/igniterImpedanceTelemetry';

const RISK_STYLE: Record<ImpedanceRisk, { cell: string; text: string; label: string }> = {
  UNKNOWN:   { cell: 'bg-muted/20 border-border/20',            text: 'text-muted-foreground/60', label: '—' },
  NOMINAL:   { cell: 'bg-emerald-500/10 border-emerald-500/30', text: 'text-emerald-400',         label: 'OK' },
  DRIFT:     { cell: 'bg-amber-500/10 border-amber-500/30',     text: 'text-amber-300',           label: 'DRIFT' },
  PRE_OPEN:  { cell: 'bg-amber-500/20 border-amber-500/50',     text: 'text-amber-200',           label: 'PRE-OPEN' },
  PRE_SHORT: { cell: 'bg-orange-600/25 border-orange-500/60',   text: 'text-orange-200',          label: 'PRE-SHORT' },
  OPEN:      { cell: 'bg-zinc-700/30 border-zinc-500/40',       text: 'text-zinc-300',            label: 'OPEN' },
  SHORT:     { cell: 'bg-red-600/25 border-red-500/60',         text: 'text-red-200',             label: 'SHORT' },
};

function Cell({ a }: { a: ImpedanceAnalysis }) {
  const s = RISK_STYLE[a.risk];
  const critical = a.risk === 'SHORT' || a.risk === 'PRE_SHORT';
  return (
    <div
      title={`CH ${String(a.pin + 1).padStart(2, '0')} — ${a.reason}`}
      className={cn(
        'flex flex-col items-center justify-center rounded border p-1 transition-colors',
        s.cell,
        critical && 'animate-pulse',
      )}
    >
      <span className="text-[8px] font-mono text-muted-foreground/60">
        CH{String(a.pin + 1).padStart(2, '0')}
      </span>
      <span className={cn('text-[9px] font-black font-mono leading-tight', s.text)}>{s.label}</span>
      <span className="text-[7px] font-mono text-muted-foreground/50">
        {Number.isFinite(a.ohms) ? `${a.ohms.toFixed(1)}Ω` : '∞'}
      </span>
      <span
        className={cn(
          'text-[7px] font-mono',
          a.slope < -0.05 ? 'text-orange-300' : a.slope > 0.05 ? 'text-sky-300' : 'text-muted-foreground/40',
        )}
      >
        {a.slope > 0 ? '▲' : a.slope < 0 ? '▼' : '·'}
        {Math.abs(a.slope).toFixed(2)}
      </span>
    </div>
  );
}

export default function IgniterTelemetryPanel({ intervalMs = 2000 }: { intervalMs?: number }) {
  const { analyses, alerts, worst, running, setRunning, sweeps, lastSweepAt, reset } =
    useIgniterTelemetry(intervalMs);

  // Alerta antecipado: notifica uma vez por pino ao entrar em risco crítico.
  const notifiedRef = useRef<Map<number, ImpedanceRisk>>(new Map());
  useEffect(() => {
    for (const a of alerts) {
      if (a.risk !== 'PRE_SHORT' && a.risk !== 'SHORT') continue;
      if (notifiedRef.current.get(a.pin) === a.risk) continue;
      notifiedRef.current.set(a.pin, a.risk);
      toast.warning(
        a.risk === 'SHORT'
          ? `CURTO · CH${String(a.pin + 1).padStart(2, '0')}`
          : `ALERTA ANTECIPADO · CH${String(a.pin + 1).padStart(2, '0')}`,
        { description: a.reason, duration: 8000 },
      );
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.([40, 60, 40]);
      }
    }
    // Limpa memória de notificação quando o pino normaliza.
    for (const a of analyses) {
      if (a.risk !== 'PRE_SHORT' && a.risk !== 'SHORT') notifiedRef.current.delete(a.pin);
    }
  }, [alerts, analyses]);

  const worstStyle = RISK_STYLE[worst];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className={cn('flex items-center gap-1.5 rounded border px-2 py-1', worstStyle.cell)}>
          <Activity className={cn('w-3 h-3', worstStyle.text)} aria-hidden />
          <span className={cn('text-[10px] font-mono font-bold tracking-widest', worstStyle.text)}>
            {worstStyle.label}
          </span>
        </div>
        <span className="text-[9px] font-mono text-zinc-500 uppercase tracking-widest">
          {sweeps} varreduras · {lastSweepAt ? new Date(lastSweepAt).toLocaleTimeString() : '—'}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRunning(!running)}
            aria-label={running ? 'Pausar telemetria' : 'Retomar telemetria'}
            className="flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900/70 px-2 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-zinc-200 hover:bg-zinc-800"
          >
            {running ? <Pause className="w-3 h-3" aria-hidden /> : <Play className="w-3 h-3" aria-hidden />}
            {running ? 'Pausar' : 'Retomar'}
          </button>
          <button
            type="button"
            onClick={reset}
            aria-label="Zerar histórico de telemetria"
            className="flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900/70 px-2 py-1 text-[9px] font-mono font-bold uppercase tracking-widest text-zinc-200 hover:bg-zinc-800"
          >
            <RotateCcw className="w-3 h-3" aria-hidden />
            Reset
          </button>
        </div>
      </div>

      {alerts.length > 0 && (
        <ul className="space-y-1" aria-live="polite">
          {alerts.slice(0, 4).map((a) => (
            <li
              key={a.pin}
              className={cn(
                'flex items-start gap-2 rounded border px-2 py-1.5 text-[10px] font-mono',
                RISK_STYLE[a.risk].cell,
                RISK_STYLE[a.risk].text,
              )}
            >
              <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" aria-hidden />
              <span>
                <strong className="font-black">CH{String(a.pin + 1).padStart(2, '0')}</strong> · {a.reason}
                {a.secondsToShort !== null && a.risk === 'PRE_SHORT' && (
                  <> — aja antes do E-STOP</>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {analyses.length === 0 ? (
        <p className="text-[10px] font-mono text-zinc-600 uppercase tracking-widest py-3 text-center">
          — aguardando primeira varredura —
        </p>
      ) : (
        <div className="grid grid-cols-8 gap-1">
          {analyses.map((a) => (
            <Cell key={a.pin} a={a} />
          ))}
        </div>
      )}

      <p className="text-[9px] font-mono text-zinc-600">
        Leitura passiva de impedância. Tendência ▼ indica caminho para curto; o alerta é emitido
        antes do limiar de intertravamento.
      </p>
    </div>
  );
}
