/**
 * DMXLinkStatusIndicator — chip persistente com o estado ao vivo do link DMX.
 *
 * Mostra: transporte, universo, latência EMA + pico, idade do último frame
 * confirmado, contagem de frames enviados/falhados e um popover com o
 * histórico das últimas causas de falha (`describeTransportFailure` já
 * traduziu, então cai como-está).
 */
import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cable, Trash2, Wifi } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Popover, PopoverContent, PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import {
  useDmxConnectionStatus,
  clearDmxFailureLog,
} from '@/lib/dmxConnectionStatus';

const TRANSPORT_SHORT: Record<string, string> = {
  'web-serial': 'USB Serial',
  'capacitor-usb': 'USB Nativo',
  'webusb-ftdi': 'WebUSB',
  'artnet': 'Art-Net',
};

function formatAge(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m`;
}

export default function DMXLinkStatusIndicator({ compact = false }: { compact?: boolean }) {
  const s = useDmxConnectionStatus();
  // tick apenas para animar "idade" quando conectado
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!s.connected) return;
    const id = setInterval(() => setTick(t => t + 1), 500);
    return () => clearInterval(id);
  }, [s.connected]);

  const ageMs = s.lastFrameAt ? Date.now() - s.lastFrameAt : null;
  const stale = ageMs != null && ageMs > 1500;
  const hasErr = !!s.lastError;
  const dotColor = !s.connected
    ? 'bg-muted-foreground/40'
    : stale || hasErr
      ? 'bg-amber-400'
      : 'bg-emerald-400';

  return (
    <div className={cn(
      'rounded-lg border bg-muted/5 px-2 py-1.5 flex items-center gap-2 text-[10px]',
      s.connected ? 'border-emerald-500/30' : 'border-border/40',
      hasErr && 'border-amber-500/40',
    )}>
      <span className={cn('w-2 h-2 rounded-full shrink-0', dotColor, s.connected && !stale && 'animate-pulse')} />

      <div className="flex items-center gap-1 min-w-0 flex-1">
        {s.transport === 'artnet'
          ? <Wifi className="w-3 h-3 text-cyan-400 shrink-0" />
          : <Cable className="w-3 h-3 text-cyan-400 shrink-0" />}
        <span className="font-semibold truncate">
          {s.connected
            ? (TRANSPORT_SHORT[s.transport ?? ''] ?? s.transport ?? 'Link')
            : 'Desconectado'}
        </span>
        {s.connected && s.universe != null && (
          <Badge variant="outline" className="text-[8px] px-1 py-0 h-3.5 shrink-0">
            U{s.universe}
          </Badge>
        )}
      </div>

      {s.connected && (
        <div className="flex items-center gap-2 tabular-nums text-muted-foreground shrink-0">
          {s.latencyMs != null && (
            <span title={`Latência EMA · pico ${s.latencyMaxMs ?? 0}ms`}>
              {s.latencyMs.toFixed(1)}ms
            </span>
          )}
          {ageMs != null && (
            <span className={cn(stale && 'text-amber-400 font-semibold')} title="Idade do último frame OK">
              {formatAge(ageMs)}
            </span>
          )}
          {!compact && (
            <span title="Frames enviados / falhados">
              {s.framesSent}
              {s.framesFailed > 0 && <span className="text-destructive">/{s.framesFailed}</span>}
            </span>
          )}
        </div>
      )}

      <Popover>
        <PopoverTrigger asChild>
          <button
            className={cn(
              'shrink-0 rounded p-0.5 transition-colors',
              hasErr ? 'text-amber-400 hover:text-amber-300' : 'text-muted-foreground/60 hover:text-foreground',
            )}
            title="Histórico de falhas de link"
            aria-label="Histórico de falhas"
          >
            {hasErr
              ? <AlertTriangle className="w-3 h-3" />
              : <CheckCircle2 className="w-3 h-3" />}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 p-2 text-[10px]">
          <div className="flex items-center justify-between mb-1.5">
            <span className="font-bold uppercase text-[9px] text-muted-foreground">Falhas de link</span>
            {s.failureLog.length > 0 && (
              <Button
                size="sm" variant="ghost"
                className="h-5 px-1.5 text-[9px]"
                onClick={clearDmxFailureLog}
              >
                <Trash2 className="w-3 h-3 mr-1" /> Limpar
              </Button>
            )}
          </div>
          {s.failureLog.length === 0 ? (
            <p className="text-muted-foreground/70 text-[9px] py-2 text-center">
              Nenhuma falha registrada nesta sessão.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-56 overflow-y-auto">
              {s.failureLog.map((f, i) => (
                <li key={`${f.at}-${i}`} className="border-l-2 border-amber-500/40 pl-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[9px] text-amber-300 truncate">{f.reason}</span>
                    <span className="text-muted-foreground/60 text-[8px] tabular-nums shrink-0">
                      {new Date(f.at).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="text-foreground/90 leading-tight break-words">{f.message}</p>
                  {f.action && (
                    <p className="text-muted-foreground/70 leading-tight mt-0.5 italic">→ {f.action}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}
