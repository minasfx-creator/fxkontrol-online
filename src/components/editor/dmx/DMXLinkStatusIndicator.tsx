/**
 * DMXLinkStatusIndicator — chip persistente com o estado ao vivo do link DMX.
 *
 * Modo operador (`onReconnect`/`onBlackout`): botões grandes de ação rápida
 * pensados para uso ao vivo (dedo grosso, palco escuro, luz forte). Nunca
 * toca no SafetyStateMachine — Blackout aqui é apenas "kill the look" no
 * frame DMX corrente; E-STOP real permanece com o Global E-STOP button.
 *
 * Traffic-light de latência: ≤25ms verde · ≤75ms amber · >75ms vermelho.
 */
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Cable, Trash2, Wifi, RotateCw, PowerOff } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Popover, PopoverContent, PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import {
  useDmxConnectionStatus,
  clearDmxFailureLog,
} from '@/lib/dmxConnectionStatus';
import { haptics } from '@/lib/haptics';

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

function latencyTier(ms: number | null): 'ok' | 'warn' | 'bad' | 'unknown' {
  if (ms == null) return 'unknown';
  if (ms <= 25) return 'ok';
  if (ms <= 75) return 'warn';
  return 'bad';
}

interface Props {
  compact?: boolean;
  /** Fired when the operator taps "Reconectar" — usually opens the pairing wizard. */
  onReconnect?: () => void;
  /**
   * Fired when the operator taps "Blackout": should zero the DMX frame and
   * push it to the wire. UI shows the button only when `stream` is up.
   * Non-safety-critical — real E-STOP still lives on the GlobalEStopButton.
   */
  onBlackout?: () => Promise<boolean> | boolean | void;
}

export default function DMXLinkStatusIndicator({ compact = false, onReconnect, onBlackout }: Props) {
  const s = useDmxConnectionStatus();

  // Tick para animar "idade" quando conectado
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!s.connected) return;
    const id = setInterval(() => setTick(t => t + 1), 500);
    return () => clearInterval(id);
  }, [s.connected]);

  // Toast automático em transições conectado → desconectado no meio do show,
  // pra que o operador saiba mesmo sem estar olhando o painel.
  const wasConnected = useRef(false);
  useEffect(() => {
    if (wasConnected.current && !s.connected) {
      const last = s.lastError;
      toast.error(
        last?.message ?? 'Link DMX caiu',
        {
          description: last?.action ?? 'Toque em Reconectar para reabrir a porta.',
          duration: 8000,
          action: onReconnect
            ? { label: 'Reconectar', onClick: () => onReconnect() }
            : undefined,
        },
      );
    }
    wasConnected.current = s.connected;
  }, [s.connected, s.lastError, onReconnect]);

  const ageMs = s.lastFrameAt ? Date.now() - s.lastFrameAt : null;
  const stale = ageMs != null && ageMs > 1500;
  const hasErr = !!s.lastError;
  const tier = latencyTier(s.latencyMs);

  const dotColor = !s.connected
    ? 'bg-muted-foreground/40'
    : stale
      ? 'bg-amber-400'
      : tier === 'bad'
        ? 'bg-destructive'
        : tier === 'warn'
          ? 'bg-amber-400'
          : 'bg-emerald-400';

  const handleReconnect = () => {
    haptics.tap().catch(() => {});
    onReconnect?.();
  };
  const handleBlackout = async () => {
    haptics.fire().catch(() => {});
    const ok = await Promise.resolve(onBlackout?.());
    toast.warning('⚫ Blackout DMX aplicado', {
      description: ok === false
        ? 'Nenhum stream ativo — buffer foi zerado.'
        : 'Todos os canais em 0 no próximo frame.',
      duration: 3000,
    });
  };

  return (
    <div className={cn(
      'rounded-lg border bg-muted/5 flex flex-col gap-1.5',
      s.connected ? 'border-emerald-500/30' : 'border-border/40',
      hasErr && !s.connected && 'border-amber-500/40',
      compact ? 'px-2 py-1.5' : 'px-2.5 py-2',
    )}>
      <div className="flex items-center gap-2 text-[10px]">
        <span
          className={cn('w-2 h-2 rounded-full shrink-0', dotColor, s.connected && !stale && tier === 'ok' && 'animate-pulse')}
          aria-label={s.connected ? `Link ${tier}` : 'Sem link'}
        />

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
              <span
                className={cn(
                  tier === 'bad' && 'text-destructive font-semibold',
                  tier === 'warn' && 'text-amber-400',
                )}
                title={`Latência EMA · pico ${s.latencyMaxMs ?? 0}ms · verde ≤25 · amber ≤75 · red >75`}
              >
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
                'shrink-0 rounded p-1 transition-colors min-w-[28px] min-h-[28px] flex items-center justify-center',
                hasErr ? 'text-amber-400 hover:text-amber-300' : 'text-muted-foreground/60 hover:text-foreground',
              )}
              title="Histórico de falhas de link"
              aria-label="Histórico de falhas"
            >
              {hasErr
                ? <AlertTriangle className="w-3.5 h-3.5" />
                : <CheckCircle2 className="w-3.5 h-3.5" />}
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

      {/* Ações rápidas — só aparecem quando fornecidas. Alvo mínimo 44×44
          pra uso ao vivo (WCAG target-size + dedo em palco escuro). */}
      {(onReconnect || onBlackout) && (
        <div className="flex items-center gap-1.5">
          {onReconnect && !s.connected && (
            <Button
              size="sm"
              onClick={handleReconnect}
              className="flex-1 min-h-[44px] text-[11px] font-bold bg-cyan-500 hover:bg-cyan-600 text-white"
            >
              <RotateCw className="w-4 h-4 mr-1.5" />
              Reconectar
            </Button>
          )}
          {onBlackout && s.connected && (
            <Button
              size="sm"
              variant="destructive"
              onClick={handleBlackout}
              className="flex-1 min-h-[44px] text-[11px] font-bold"
              title="Zera todos os canais no próximo frame (não substitui o E-STOP)"
            >
              <PowerOff className="w-4 h-4 mr-1.5" />
              Blackout
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
