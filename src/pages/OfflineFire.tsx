/**
 * OfflineFire — Página dedicada para operação de disparo real 100% offline.
 *
 * Requisitos safety-critical:
 *   • Precacheada via vite-plugin-pwa (autoUpdate) — abre sem internet.
 *   • Toda ação de armar/disparar passa pelo commandBus (nunca por handlers
 *     diretos ao FieldBus/SafetyStateMachine).
 *   • Exibe workMode canônico e força opt-in explícito para real_operation.
 *   • Zero chamadas de rede no render loop (nenhum fetch/supabase/websocket).
 *
 * Layout:
 *   1. Status bar (online, workMode, cue count, timestamp)
 *   2. Continuity Matrix (FXK16 4×8)
 *   3. Transport (Play/Pause/Stop do show compilado)
 *   4. Cue list com Hold-to-Fire individual
 *   5. Fire manual por canal (1..16)
 *   6. Rodapé com instrução de recuperação (E-STOP global já vive no Layout)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useProjectStore } from '@/store/useProjectStore';
import { commandBus } from '@/core/command/CommandBus';
import { useWorkMode, setWorkMode, getWorkMode, type WorkMode } from '@/lib/workMode';
import { useHoldToConfirm } from '@/hooks/useHoldToConfirm';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import {
  Play, Pause, Square, WifiOff, Wifi, ShieldAlert, Flame,
  RefreshCw, Zap, RadioTower,
} from 'lucide-react';
import ContinuityMatrix from '@/components/editor/ContinuityMatrix';
import { toast } from 'sonner';

// ── Online status hook (offline-safe: NO network calls) ───────────────
function useOnlineStatus(): boolean {
  const [online, setOnline] = useState<boolean>(
    typeof navigator === 'undefined' ? true : navigator.onLine,
  );
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

// ── Hold-to-fire cell (per cue / per channel) ─────────────────────────
interface HoldFireButtonProps {
  label: string;
  sub?: string;
  disabled?: boolean;
  duration?: number;
  onFire: () => void;
  variant?: 'cue' | 'channel';
}

function HoldFireButton({
  label, sub, disabled, duration = 800, onFire, variant = 'channel',
}: HoldFireButtonProps) {
  const { progress, isHolding, startHold, cancelHold } = useHoldToConfirm({
    duration, onConfirm: onFire, hapticOnConfirm: 'fire',
  });
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={disabled ? undefined : startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      className={cn(
        'relative overflow-hidden rounded-lg border-2 transition-all select-none',
        'flex flex-col items-center justify-center gap-0.5 font-mono font-black',
        variant === 'cue'
          ? 'min-h-[56px] px-3 py-2 text-xs w-full'
          : 'aspect-square text-sm',
        disabled
          ? 'border-border/20 bg-muted/20 text-muted-foreground/40 cursor-not-allowed'
          : isHolding
            ? 'border-red-500 bg-red-500/25 text-red-100'
            : 'border-red-500/40 bg-red-500/10 text-red-200 hover:border-red-500/60 hover:bg-red-500/15 active:scale-[0.98]',
      )}
    >
      {/* progress bar */}
      <div
        className="absolute inset-x-0 bottom-0 bg-red-500/60 transition-none"
        style={{ height: `${progress * 100}%`, opacity: 0.35 }}
      />
      <span className="relative z-10 leading-none truncate max-w-full">{label}</span>
      {sub && (
        <span className="relative z-10 text-[9px] text-red-300/70 font-normal leading-none truncate max-w-full">
          {sub}
        </span>
      )}
    </button>
  );
}

// ── Main page ─────────────────────────────────────────────────────────
export default function OfflineFire() {
  const online = useOnlineStatus();
  const mode = useWorkMode();
  const cues = useProjectStore(s => s.cueMarkers);
  const isPlaying = useProjectStore(s => s.isPlaying);
  const setPlaying = useProjectStore(s => s.setPlaying);
  const setCurrentTime = useProjectStore(s => s.setCurrentTime);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Explicit opt-in for real_operation (mode arm)
  const enterRealMode = useCallback(() => {
    if (getWorkMode() === 'real_operation') return;
    setWorkMode('real_operation');
    toast.warning('MODO REAL ativado — interlocks físicos ligados.', { duration: 4000 });
  }, []);
  const exitRealMode = useCallback(() => {
    setWorkMode('simulation');
    toast.success('Voltou para SIMULAÇÃO — modo seguro.');
  }, []);

  // Transport (via commandBus — nunca chama executor direto)
  const handlePlay = useCallback(() => {
    setPlaying(true);
    commandBus.dispatch({ type: 'ARM_SYSTEM' });
  }, [setPlaying]);
  const handlePause = useCallback(() => {
    setPlaying(false);
    commandBus.dispatch({ type: 'DISARM_SYSTEM' });
  }, [setPlaying]);
  const handleStop = useCallback(() => {
    setPlaying(false);
    setCurrentTime(0);
    commandBus.dispatch({ type: 'DISARM_SYSTEM' });
  }, [setPlaying, setCurrentTime]);

  // Cue fire — passa payload rastreável ao gateway/CommandBus
  const fireCue = useCallback((cueId: string, label: string, time: number) => {
    commandBus.dispatch({
      type: 'FIRE',
      payload: { source: 'offline-fire', cueId, label, cueTime: time, ts: Date.now() },
    });
    toast.success(`FIRE · cue ${label}`, { duration: 1500 });
  }, []);

  const fireChannel = useCallback((channel: number) => {
    commandBus.dispatch({
      type: 'FIRE',
      payload: { source: 'offline-fire', mode: 'manual-channel', channel, ts: Date.now() },
    });
    toast.success(`FIRE · CH${String(channel).padStart(2, '0')}`, { duration: 1200 });
  }, []);

  const eStop = useCallback(() => {
    commandBus.dispatch({ type: 'E_STOP' });
    setPlaying(false);
    toast.error('E-STOP disparado.');
  }, [setPlaying]);

  const sortedCues = useMemo(
    () => [...cues].sort((a, b) => a.time - b.time),
    [cues],
  );

  const modeStyle: Record<WorkMode, string> = {
    design: 'bg-muted/40 border-border/40 text-muted-foreground',
    simulation: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200',
    real_operation: 'bg-red-500/20 border-red-500/60 text-red-200 animate-pulse',
  };
  const modeLabel: Record<WorkMode, string> = {
    design: 'DESIGN',
    simulation: 'SIMULAÇÃO',
    real_operation: 'DISPARO REAL',
  };

  const canFire = mode === 'real_operation';

  return (
    <div className="min-h-[100dvh] w-full bg-[#050810] text-foreground pb-24">
      {/* SEO / a11y */}
      <header className="sr-only">
        <h1>Disparo Offline — FX KONTROL</h1>
        <p>Página dedicada de disparo real com capacidade offline via service worker.</p>
      </header>

      {/* ── Status Bar ── */}
      <div className="sticky top-0 z-20 backdrop-blur-md bg-[#050810]/85 border-b border-border/40">
        <div className="max-w-5xl mx-auto px-4 py-2 flex items-center gap-2 flex-wrap">
          <Flame className="w-4 h-4 text-red-400" />
          <span className="text-xs font-black tracking-wider uppercase">Offline Fire</span>
          <Badge
            variant="outline"
            className={cn('text-[10px] font-mono border-2', modeStyle[mode])}
          >
            {modeLabel[mode]}
          </Badge>
          {online ? (
            <Badge variant="outline" className="text-[10px] gap-1 border-emerald-500/40 text-emerald-300">
              <Wifi className="w-3 h-3" /> ONLINE
            </Badge>
          ) : (
            <Badge variant="outline" className="text-[10px] gap-1 border-amber-500/40 text-amber-300">
              <WifiOff className="w-3 h-3" /> OFFLINE
            </Badge>
          )}
          <span className="text-[10px] font-mono text-muted-foreground ml-auto">
            {now.toLocaleTimeString([], { hour12: false })} · {sortedCues.length} cue{sortedCues.length !== 1 && 's'}
          </span>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">

        {/* ── Real Mode Gate (explicit opt-in) ── */}
        {mode !== 'real_operation' && (
          <div className="rounded-lg border-2 border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-bold text-amber-100">
                  Modo <span className="uppercase">{modeLabel[mode]}</span> — disparo bloqueado
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                  Ative <span className="font-bold text-red-300">DISPARO REAL</span> apenas com
                  perímetro seguro, continuidade verificada e E-STOP acessível. Todos os disparos
                  passam pelo Command Bus e são auditados no black box.
                </p>
              </div>
            </div>
            <Button
              onClick={enterRealMode}
              variant="destructive"
              className="w-full min-h-[52px] text-sm font-black tracking-wider"
            >
              <ShieldAlert className="w-4 h-4 mr-2" /> ATIVAR MODO DISPARO REAL
            </Button>
          </div>
        )}

        {mode === 'real_operation' && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/5 p-3 flex items-center gap-3">
            <RadioTower className="w-5 h-5 text-red-400 animate-pulse" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black text-red-200 uppercase tracking-wider">
                Interlocks físicos ligados
              </p>
              <p className="text-[10px] text-muted-foreground">
                Toque e segure para disparar. E-STOP global no topo direito.
              </p>
            </div>
            <Button
              onClick={exitRealMode}
              variant="outline"
              size="sm"
              className="text-[10px] border-amber-500/40 text-amber-200 hover:bg-amber-500/10"
            >
              Sair
            </Button>
          </div>
        )}

        {/* ── Transport ── */}
        <section className="rounded-lg border border-border/40 bg-card/40 p-3 space-y-2">
          <h2 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground">
            Transport · Show
          </h2>
          <div className="grid grid-cols-3 gap-2">
            <Button
              onClick={handlePlay}
              disabled={!canFire || isPlaying}
              className="min-h-[56px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40"
            >
              <Play className="w-5 h-5 mr-1" /> PLAY
            </Button>
            <Button
              onClick={handlePause}
              disabled={!isPlaying}
              variant="outline"
              className="min-h-[56px] font-bold border-amber-500/40 text-amber-200 hover:bg-amber-500/10"
            >
              <Pause className="w-5 h-5 mr-1" /> PAUSE
            </Button>
            <Button
              onClick={handleStop}
              variant="outline"
              className="min-h-[56px] font-bold border-border/40"
            >
              <Square className="w-5 h-5 mr-1" /> STOP
            </Button>
          </div>
        </section>

        {/* ── Continuity Matrix ── */}
        <section className="rounded-lg border border-border/40 bg-card/40 p-3 space-y-2">
          <h2 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <RefreshCw className="w-3 h-3" /> Continuidade · FXK16 (4×8)
          </h2>
          <ContinuityMatrix />
        </section>

        {/* ── Cue List Hold-to-Fire ── */}
        <section className="rounded-lg border border-border/40 bg-card/40 p-3 space-y-2">
          <h2 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <Flame className="w-3 h-3" /> Cues · Hold-to-Fire (800ms)
          </h2>
          {sortedCues.length === 0 ? (
            <p className="text-[11px] text-muted-foreground py-6 text-center">
              Nenhum cue no ShowPlan atual.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {sortedCues.map(cue => (
                <HoldFireButton
                  key={cue.id}
                  variant="cue"
                  label={cue.label || `T+${cue.time.toFixed(1)}s`}
                  sub={`T+${cue.time.toFixed(2)}s`}
                  disabled={!canFire}
                  onFire={() => fireCue(cue.id, cue.label, cue.time)}
                />
              ))}
            </div>
          )}
        </section>

        {/* ── Manual Channel Fire 1..16 ── */}
        <section className="rounded-lg border border-border/40 bg-card/40 p-3 space-y-2">
          <h2 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <Zap className="w-3 h-3" /> Canais Manuais · CH01–CH16
          </h2>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {Array.from({ length: 16 }, (_, i) => i + 1).map(ch => (
              <HoldFireButton
                key={ch}
                variant="channel"
                label={String(ch).padStart(2, '0')}
                disabled={!canFire}
                onFire={() => fireChannel(ch)}
              />
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground pt-1">
            Requer módulo FXK16 pareado e continuidade OK no canal correspondente.
          </p>
        </section>

        {/* ── Emergency ── */}
        <section className="pt-2">
          <Button
            onClick={eStop}
            variant="destructive"
            className="w-full min-h-[64px] text-base font-black tracking-widest"
          >
            <ShieldAlert className="w-6 h-6 mr-2" /> E-STOP
          </Button>
          <p className="text-[10px] text-muted-foreground text-center mt-2 leading-relaxed">
            Página offline-first · precacheada · funciona sem internet após a 1ª visita ao app publicado.
            <br />
            Todos os comandos são auditados no Command Bus e no Black Box.
          </p>
        </section>
      </div>
    </div>
  );
}
