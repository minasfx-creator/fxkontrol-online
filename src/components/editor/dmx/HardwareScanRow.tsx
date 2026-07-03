/**
 * HardwareScanRow — one line per transport in the wizard scanner.
 * Honest badge only (never synthesizes state).
 */
import { Check, Minus, AlertTriangle, Loader2 } from 'lucide-react';
import type { ScanResult } from '@/lib/fxkDmxHardwareScanner';
import { cn } from '@/lib/utils';

interface Props {
  result?: ScanResult;
  scanning?: boolean;
  transportLabel: string;
}

export function HardwareScanRow({ result, scanning, transportLabel }: Props) {
  const status = result?.status ?? (scanning ? 'scanning' : 'idle');
  const iconMap: Record<string, JSX.Element> = {
    found: <Check className="w-4 h-4 text-emerald-400" />,
    none: <Minus className="w-4 h-4 text-muted-foreground/50" />,
    unavailable: <Minus className="w-4 h-4 text-muted-foreground/30" />,
    timeout: <AlertTriangle className="w-4 h-4 text-amber-400" />,
    error: <AlertTriangle className="w-4 h-4 text-destructive" />,
    scanning: <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />,
    idle: <Minus className="w-4 h-4 text-muted-foreground/30" />,
  };
  const detail = result?.device?.displayLabel
    ?? (status === 'found' ? 'pronto' :
        status === 'none' ? 'nada' :
        status === 'unavailable' ? 'indisponível' :
        status === 'timeout' ? 'sem resposta' :
        status === 'error' ? (result?.error ?? 'erro') :
        status === 'scanning' ? 'escaneando…' : '—');

  return (
    <div className={cn(
      'flex items-center gap-3 px-3 py-2.5 rounded-lg border transition-colors',
      status === 'found' ? 'border-emerald-500/40 bg-emerald-500/5' :
      status === 'timeout' ? 'border-amber-500/30 bg-amber-500/5' :
      status === 'error' ? 'border-destructive/30 bg-destructive/5' :
      'border-border/40 bg-muted/5',
    )}>
      <div className="shrink-0">{iconMap[status]}</div>
      <div className="flex-1 min-w-0">
        <p className="text-[11px] font-semibold text-foreground">{transportLabel}</p>
        <p className="text-[10px] text-muted-foreground truncate" title={detail}>{detail}</p>
      </div>
    </div>
  );
}
