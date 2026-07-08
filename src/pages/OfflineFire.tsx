/**
 * OfflineFire — Página dedicada para operação de disparo real 100% offline.
 *
 * Refino Rodada 2 (fxkdmx real DMX):
 *   • Painel DMX Link (Art-Net WS bridge) — universe, start channel, WS URL,
 *     connect/disconnect, status live, contador de pacotes.
 *   • Mapping canônico CH01..CH16 → dmxChannel = startChannel + (n-1)
 *   • Cada FIRE envia frame DMX real via artNetBridge.sendDmx (valor 255) +
 *     audita no commandBus. Hold-libera zera a saída do canal (fail-safe).
 *   • E-STOP: broadcast frame all-zero + ArtSync + commandBus.E_STOP.
 *   • Cue FIRE broadcast: aciona todos os pinos configurados por 400ms.
 *   • Persistência de config em localStorage (universe/startCh/wsUrl/holdMs).
 *   • Zero fetch/supabase — só WebSocket local do bridge (LAN/USB-relay).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useProjectStore } from '@/store/useProjectStore';
import { commandBus } from '@/core/command/CommandBus';
import { useWorkMode, setWorkMode, getWorkMode, type WorkMode } from '@/lib/workMode';
import { useHoldToConfirm } from '@/hooks/useHoldToConfirm';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  Play, Pause, Square, ShieldAlert, Flame,
  RefreshCw, Zap, RadioTower, Link2, Link2Off, Settings2,
  Radio, Signal, Battery, Cpu,
} from 'lucide-react';

import ContinuityMatrix from '@/components/editor/ContinuityMatrix';
import { toast } from 'sonner';
import { artNetBridge, type ArtNetState } from '@/core/protocols/ArtNetBridge';
import { useSfxChannelStore } from '@/store/useSfxChannelStore';
import type { SFXChannel, SFXType } from '@/components/editor/live-firing/types';
import { SFX_TYPES } from '@/components/editor/live-firing/constants';

/**
 * Showven device semantics (from SHOWVEN_LIBRARY / manuais).
 * safetyOffset é 1-based dentro do bloco DMX do device (ex.: SPARKULAR CH2 = safety).
 * fireValue default respeita a faixa "enable" real do equipamento.
 */
interface ShowvenProfile {
  label: string;
  safetyOffset?: number;  // 1-based within device block
  safetyValue?: number;
  primaryOffset: number;  // 1-based
  primaryValue: number;   // default intensity (0..255)
  pulseMs: number;        // firing duration in ms
  note: string;
}
const SHOWVEN_PROFILES: Record<SFXType, ShowvenProfile> = {
  spark:    { label: 'SPARKULAR',  safetyOffset: 2, safetyValue: 255, primaryOffset: 1, primaryValue: 255, pulseMs: 2500, note: 'CH1 height · CH2 safety=255' },
  flame:    { label: 'cFLAMER',    safetyOffset: 2, safetyValue: 245, primaryOffset: 1, primaryValue: 200, pulseMs: 800,  note: 'CH1 flame(111-255) · CH2 compression=245' },
  co2:      { label: 'CO₂ JET',                                       primaryOffset: 1, primaryValue: 255, pulseMs: 500,  note: 'Blast curto · alta pressão' },
  cryo:     { label: 'CRYO JET',                                      primaryOffset: 1, primaryValue: 255, pulseMs: 500,  note: 'Blast curto · N₂ líquido' },
  confetti: { label: 'CONFETTI',                                      primaryOffset: 1, primaryValue: 255, pulseMs: 2000, note: 'Pulso 2s' },
  streamer: { label: 'STREAMER',                                      primaryOffset: 1, primaryValue: 255, pulseMs: 2000, note: 'Pulso 2s' },
  haze:     { label: 'HAZE',                                          primaryOffset: 1, primaryValue: 180, pulseMs: 5000, note: 'Contínuo curto' },
  fog:      { label: 'FOG',                                           primaryOffset: 1, primaryValue: 200, pulseMs: 3000, note: 'Fog burst' },
  snow:     { label: 'SNOW',                                          primaryOffset: 1, primaryValue: 200, pulseMs: 5000, note: 'Snow burst' },
  bubble:   { label: 'BUBBLE',                                        primaryOffset: 1, primaryValue: 200, pulseMs: 5000, note: 'Bubble burst' },
  laser:    { label: 'LASER',                                         primaryOffset: 1, primaryValue: 255, pulseMs: 5000, note: 'ILDA proxy' },
  custom:   { label: 'DMX GENÉRICO',                                  primaryOffset: 1, primaryValue: 255, pulseMs: 1000, note: 'DMX direto' },
};

// ── Config persistence ────────────────────────────────────────────────
const CFG_KEY = 'fxk.offlineFire.dmx.v1';
interface DmxCfg {
  wsUrl: string;
  universe: number;
  startChannel: number;
  holdMs: number;
  fireValue: number;
  pulseMs: number;
}

const DEFAULT_CFG: DmxCfg = {
  wsUrl: 'ws://localhost:7893/artnet',
  universe: 0,
  startChannel: 1,
  holdMs: 800,
  fireValue: 255,
  pulseMs: 400,
};
function loadCfg(): DmxCfg {
  if (typeof localStorage === 'undefined') return DEFAULT_CFG;
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (!raw) return DEFAULT_CFG;
    return { ...DEFAULT_CFG, ...JSON.parse(raw) };
  } catch { return DEFAULT_CFG; }
}
function saveCfg(c: DmxCfg) {
  try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch { /* quota */ }
}




// ── Art-Net link status hook ──────────────────────────────────────────
function useArtNetLink() {
  const [state, setState] = useState<ArtNetState>(() => artNetBridge.getState());
  useEffect(() => {
    const off = artNetBridge.onChange(setState);
    return () => { off(); };
  }, []);
  const stats = artNetBridge.getStats();
  return { state, stats };
}

// ── Browser online/offline status ─────────────────────────────────────
function useOnlineStatus() {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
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



// ── Hold-to-fire ──────────────────────────────────────────────────────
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
      aria-label={sub ? `${label} · ${sub}` : label}
      aria-pressed={isHolding}
      onPointerDown={disabled ? undefined : startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      onKeyDown={disabled ? undefined : (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={disabled ? undefined : (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          cancelHold();
        }
      }}
      className={cn(
        'relative overflow-hidden rounded-lg border-2 transition-all select-none',
        'flex flex-col items-center justify-center gap-0.5 font-mono font-black',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-background',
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
      <div
        className="absolute inset-x-0 bottom-0 bg-red-500/60 transition-none"
        style={{ height: `${progress * 100}%`, opacity: 0.35 }}
        aria-hidden="true"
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

// ── Main ──────────────────────────────────────────────────────────────
export default function OfflineFire() {
  const mode = useWorkMode();
  const cues = useProjectStore(s => s.cueMarkers);
  const isPlaying = useProjectStore(s => s.isPlaying);
  const setPlaying = useProjectStore(s => s.setPlaying);
  const setCurrentTime = useProjectStore(s => s.setCurrentTime);
  const [cfg, setCfg] = useState<DmxCfg>(() => loadCfg());
  const [showCfg, setShowCfg] = useState(false);
  const link = useArtNetLink();
  const isOnline = useOnlineStatus();



  // Local DMX frame state (Uint8Array 512) — driver for the current universe
  const frameRef = useRef<Uint8Array>(new Uint8Array(512));
  const activeTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => { saveCfg(cfg); }, [cfg]);


  // Clean up any pending timers on unmount
  useEffect(() => {
    return () => {
      activeTimersRef.current.forEach(clearTimeout);
      activeTimersRef.current.clear();
    };
  }, []);

  // ── DMX Link connect/disconnect ─────────────────────────────────────
  const connectBridge = useCallback(() => {
    artNetBridge.connect(cfg.wsUrl);
    toast.info(`Conectando Art-Net bridge · ${cfg.wsUrl}`);
  }, [cfg.wsUrl]);
  const disconnectBridge = useCallback(() => {
    artNetBridge.disconnect();
    toast.info('Bridge Art-Net desconectada');
  }, []);

  // ── DMX pulse per channel ───────────────────────────────────────────
  const pulseDmxChannel = useCallback((oneBasedDmxCh: number, valueOn: number, pulseMs: number) => {
    const idx = oneBasedDmxCh - 1;
    if (idx < 0 || idx >= 512) return false;
    const frame = frameRef.current;
    frame[idx] = valueOn;
    artNetBridge.sendDmx(cfg.universe, frame);

    // Cancel prior timer for this channel
    const prev = activeTimersRef.current.get(idx);
    if (prev) clearTimeout(prev);
    const timer = setTimeout(() => {
      frame[idx] = 0;
      artNetBridge.sendDmx(cfg.universe, frame);
      activeTimersRef.current.delete(idx);
    }, pulseMs);
    activeTimersRef.current.set(idx, timer);
    return true;
  }, [cfg.universe]);

  const fireChannel = useCallback((channel: number) => {
    const dmxCh = cfg.startChannel + (channel - 1);
    const ok = pulseDmxChannel(dmxCh, cfg.fireValue, cfg.pulseMs);
    commandBus.dispatch({
      type: 'FIRE',
      payload: {
        source: 'offline-fire',
        mode: 'manual-channel',
        channel,
        universe: cfg.universe,
        dmxChannel: dmxCh,
        value: cfg.fireValue,
        pulseMs: cfg.pulseMs,
        transport: 'artnet-ws',
        linkState: link.state,
        dispatched: ok && link.state === 'connected',
        ts: Date.now(),
      },
    });
    if (link.state === 'connected' && ok) {
      toast.success(`FIRE · CH${String(channel).padStart(2, '0')} → U${cfg.universe}/DMX${dmxCh}`, { duration: 1200 });
    } else {
      toast.warning(`Auditado sem link · CH${channel} (bridge ${link.state})`, { duration: 1600 });
    }
  }, [cfg, pulseDmxChannel, link.state]);

  const fireCue = useCallback((cueId: string, label: string, time: number) => {
    // Broadcast: pulse ALL 16 mapped channels
    const dispatched: number[] = [];
    for (let n = 1; n <= 16; n++) {
      const dmxCh = cfg.startChannel + (n - 1);
      if (pulseDmxChannel(dmxCh, cfg.fireValue, cfg.pulseMs)) dispatched.push(dmxCh);
    }
    const linkOk = link.state === 'connected';
    commandBus.dispatch({
      type: 'FIRE',
      payload: {
        source: 'offline-fire',
        mode: 'cue-broadcast',
        cueId,
        label,
        cueTime: time,
        universe: cfg.universe,
        dmxChannels: dispatched,
        transport: 'artnet-ws',
        linkState: link.state,
        dispatched: linkOk && dispatched.length > 0,
        ts: Date.now(),
      },
    });
    if (linkOk) {
      toast.success(`FIRE · cue ${label} · ${dispatched.length} pinos`, { duration: 1500 });
    } else {
      toast.warning(`Auditado sem link · cue ${label} (bridge ${link.state})`, { duration: 1600 });
    }
  }, [cfg, pulseDmxChannel, link.state]);

  // ── Showven-aware fire (safety CH + primary CH + real device duration) ─
  const showvenChannels = useSfxChannelStore(s => s.channels);
  // Live pulse tracker: deviceId → {endsAt, durMs}. Tick re-render via _tick.
  const [activePulses, setActivePulses] = useState<Record<string, { endsAt: number; durMs: number }>>({});
  const showvenTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const [, setTick] = useState(0);
  useEffect(() => {
    if (Object.keys(activePulses).length === 0) return;
    const t = setInterval(() => setTick(x => (x + 1) & 0xffff), 100);
    return () => clearInterval(t);
  }, [activePulses]);

  const fireShowvenDevice = useCallback((device: SFXChannel) => {
    const profile = SHOWVEN_PROFILES[device.type];
    if (!profile) return;
    const base = device.dmxAddress;
    const primaryCh = base + profile.primaryOffset - 1;
    const primaryVal = Math.min(255, Math.max(0, device.intensity ?? profile.primaryValue));
    const durMs = device.duration ?? profile.pulseMs;
    const frame = frameRef.current;

    // 1) Safety channel first (SPARKULAR CH2=255, cFLAMER CH2=245 compression)
    if (profile.safetyOffset && profile.safetyValue !== undefined) {
      const safetyCh = base + profile.safetyOffset - 1;
      const sIdx = safetyCh - 1;
      if (sIdx >= 0 && sIdx < 512) frame[sIdx] = profile.safetyValue;
    }
    // 2) Primary channel to fire value
    const pIdx = primaryCh - 1;
    let dispatched = false;
    if (pIdx >= 0 && pIdx < 512) {
      frame[pIdx] = primaryVal;
      artNetBridge.sendDmx(cfg.universe, frame);
      dispatched = true;

      const prev = activeTimersRef.current.get(pIdx);
      if (prev) clearTimeout(prev);
      const prevDev = showvenTimersRef.current.get(device.id);
      if (prevDev) clearTimeout(prevDev);

      const timer = setTimeout(() => {
        frame[pIdx] = 0;
        if (profile.safetyOffset && profile.safetyValue !== undefined) {
          const sIdx = base + profile.safetyOffset - 2;
          if (sIdx >= 0 && sIdx < 512) frame[sIdx] = 0;
        }
        artNetBridge.sendDmx(cfg.universe, frame);
        activeTimersRef.current.delete(pIdx);
        showvenTimersRef.current.delete(device.id);
        setActivePulses(prev => {
          if (!prev[device.id]) return prev;
          const next = { ...prev };
          delete next[device.id];
          return next;
        });
      }, durMs);
      activeTimersRef.current.set(pIdx, timer);
      showvenTimersRef.current.set(device.id, timer);
      setActivePulses(prev => ({ ...prev, [device.id]: { endsAt: Date.now() + durMs, durMs } }));
    }

    commandBus.dispatch({
      type: 'FIRE',
      payload: {
        source: 'offline-fire',
        mode: 'showven-device',
        deviceId: device.id,
        deviceName: device.name,
        sfxType: device.type,
        manufacturer: device.manufacturer ?? 'SHOWVEN',
        universe: cfg.universe,
        dmxBase: base,
        primaryDmxChannel: primaryCh,
        primaryValue: primaryVal,
        safetyDmxChannel: profile.safetyOffset ? base + profile.safetyOffset - 1 : undefined,
        safetyValue: profile.safetyValue,
        durationMs: durMs,
        transport: 'artnet-ws',
        linkState: link.state,
        dispatched: dispatched && link.state === 'connected',
        ts: Date.now(),
      },
    });

    if (link.state === 'connected' && dispatched) {
      toast.success(`FIRE · ${device.name} · U${cfg.universe}/CH${primaryCh}@${primaryVal} · ${durMs}ms`, { duration: 1400 });
    } else {
      toast.warning(`Auditado sem link · ${device.name} (bridge ${link.state})`, { duration: 1600 });
    }
  }, [cfg.universe, link.state]);

  // Fire all devices of a family, staggered 80ms
  const fireShowvenFamily = useCallback((type: SFXType) => {
    const devs = showvenChannels.filter(c => c.type === type && c.enabled && !c.locked);
    devs.forEach((d, i) => setTimeout(() => fireShowvenDevice(d), i * 80));
    if (devs.length) toast.info(`FIRE · família ${SHOWVEN_PROFILES[type].label} · ${devs.length} devices`, { duration: 1500 });
  }, [showvenChannels, fireShowvenDevice]);

  // Soft SFX-only disarm: zero safety+primary for every configured showven device.
  const disarmAllSfx = useCallback(() => {
    const frame = frameRef.current;
    showvenTimersRef.current.forEach(clearTimeout);
    showvenTimersRef.current.clear();
    showvenChannels.forEach(dev => {
      const prof = SHOWVEN_PROFILES[dev.type];
      if (!prof) return;
      const pIdx = dev.dmxAddress + prof.primaryOffset - 2;
      if (pIdx >= 0 && pIdx < 512) frame[pIdx] = 0;
      if (prof.safetyOffset) {
        const sIdx = dev.dmxAddress + prof.safetyOffset - 2;
        if (sIdx >= 0 && sIdx < 512) frame[sIdx] = 0;
      }
    });
    artNetBridge.sendDmx(cfg.universe, frame);
    setActivePulses({});
    commandBus.dispatch({ type: 'FIRE', payload: { source: 'offline-fire', mode: 'sfx-disarm-all', universe: cfg.universe, count: showvenChannels.length, ts: Date.now() } });
    toast.warning(`SFX DISARM · ${showvenChannels.length} devices zerados`, { duration: 1800 });
  }, [cfg.universe, showvenChannels]);

  // ── E-STOP: zero out frame + broadcast ──────────────────────────────
  const eStop = useCallback(() => {
    activeTimersRef.current.forEach(clearTimeout);
    activeTimersRef.current.clear();
    frameRef.current.fill(0);
    // Send a few zero-frames for reliability over UDP relay
    for (let i = 0; i < 3; i++) artNetBridge.sendDmx(cfg.universe, frameRef.current);
    commandBus.dispatch({ type: 'E_STOP' });
    setPlaying(false);
    toast.error('E-STOP · DMX zerado + broadcast');
  }, [cfg.universe, setPlaying]);

  // ── Explicit real-mode gate ─────────────────────────────────────────
  const enterRealMode = useCallback(() => {
    if (getWorkMode() === 'real_operation') return;
    setWorkMode('real_operation');
    toast.warning('MODO REAL ativado — interlocks físicos ligados.', { duration: 4000 });
  }, []);
  const exitRealMode = useCallback(() => {
    setWorkMode('simulation');
    toast.success('Voltou para SIMULAÇÃO — modo seguro.');
  }, []);

  // ── Transport ───────────────────────────────────────────────────────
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

  const linkStyle: Record<ArtNetState, string> = {
    disconnected: 'border-border/40 text-muted-foreground',
    connecting: 'border-amber-500/40 text-amber-200 animate-pulse',
    connected: 'border-emerald-500/40 text-emerald-200',
    error: 'border-red-500/60 text-red-200',
  };
  const linkLabel: Record<ArtNetState, string> = {
    disconnected: 'DMX OFF',
    connecting: 'CONECTANDO',
    connected: 'DMX LIVE',
    error: 'DMX ERRO',
  };

  const canFire = mode === 'real_operation';

  return (
    <div className={cn(
      'min-h-[100dvh] w-full bg-[#050810] text-foreground',
      mode === 'real_operation' ? 'pb-40' : 'pb-24',
    )}>
      <header className="sr-only">
        <h1>Disparo Offline DMX — FX KONTROL</h1>
        <p>Página dedicada de disparo real via Art-Net com capacidade offline.</p>
      </header>

      {/* Status Bar */}
      <div className="sticky top-0 z-20 backdrop-blur-md bg-[#050810]/85 border-b border-border/40">
        <div className="max-w-5xl mx-auto px-3 py-2 flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <Flame className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-black tracking-wider uppercase truncate">FXK DMX</span>
          </div>
          <Badge variant="outline" className={cn('text-[10px] font-mono border-2 px-1.5 py-0', modeStyle[mode])}>
            {modeLabel[mode]}
          </Badge>
          <Badge variant="outline" className={cn('text-[10px] font-mono border-2 gap-1 px-1.5 py-0', linkStyle[link.state])}>
            {link.state === 'connected' ? <Link2 className="w-3 h-3" aria-hidden="true" /> : <Link2Off className="w-3 h-3" aria-hidden="true" />}
            {linkLabel[link.state]}
            {link.state === 'connected' && (
              <span className="opacity-70 hidden xs:inline">· U{cfg.universe} · {link.stats.sent}pkt</span>
            )}
          </Badge>
          <Badge
            variant="outline"
            className={cn(
              'text-[10px] font-mono border-2 gap-1 px-1.5 py-0',
              isOnline
                ? 'border-emerald-500/40 text-emerald-200'
                : 'border-amber-500/60 text-amber-200',
            )}
            title={isOnline ? 'Navegador online' : 'Sem internet — operando 100% offline via cache do service worker'}
          >
            {isOnline ? 'NET ONLINE' : 'NET OFFLINE'}
          </Badge>
          {Object.keys(activePulses).length > 0 && (
            <Badge variant="outline" className="text-[10px] font-mono border-2 border-red-500/60 text-red-200 animate-pulse gap-1 px-1.5 py-0">
              <Zap className="w-3 h-3" aria-hidden="true" /> {Object.keys(activePulses).length}
            </Badge>
          )}
          <span className="text-[10px] font-mono text-muted-foreground ml-auto shrink-0">
            {sortedCues.length} cue{sortedCues.length !== 1 && 's'}
          </span>
        </div>
      </div>


      <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">
        {/* DMX Link Panel */}
        <section className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <RadioTower className="w-4 h-4 text-cyan-300" aria-hidden="true" />
            <h2 className="text-[10px] font-black uppercase tracking-wider text-cyan-200 flex-1">
              DMX Link · Art-Net Bridge
            </h2>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setShowCfg(v => !v)}
              className="h-7 text-[10px] text-cyan-200"
            >
              <Settings2 className="w-3 h-3 mr-1" aria-hidden="true" /> {showCfg ? 'Ocultar' : 'Config'}
            </Button>
            {link.state === 'connected' ? (
              <Button size="sm" variant="outline" onClick={disconnectBridge} className="h-7 text-[10px] border-red-500/40 text-red-200">
                <Link2Off className="w-3 h-3 mr-1" aria-hidden="true" /> Desconectar
              </Button>
            ) : (
              <Button size="sm" onClick={connectBridge} className="h-7 text-[10px] bg-cyan-600 hover:bg-cyan-500 text-white">
                <Link2 className="w-3 h-3 mr-1" aria-hidden="true" /> Conectar
              </Button>
            )}
          </div>
          {showCfg && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="col-span-2 sm:col-span-4">
                <Label className="text-[10px] text-muted-foreground">WebSocket URL (bridge Art-Net local)</Label>
                <Input
                  value={cfg.wsUrl}
                  onChange={e => setCfg({ ...cfg, wsUrl: e.target.value })}
                  className="h-8 text-xs font-mono"
                  placeholder="ws://localhost:7893/artnet"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Universe</Label>
                <Input
                  type="number" min={0} max={32767}
                  value={cfg.universe}
                  onChange={e => setCfg({ ...cfg, universe: Math.max(0, Math.min(32767, +e.target.value || 0)) })}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Start Ch</Label>
                <Input
                  type="number" min={1} max={497}
                  value={cfg.startChannel}
                  onChange={e => setCfg({ ...cfg, startChannel: Math.max(1, Math.min(497, +e.target.value || 1)) })}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Fire Value</Label>
                <Input
                  type="number" min={1} max={255}
                  value={cfg.fireValue}
                  onChange={e => setCfg({ ...cfg, fireValue: Math.max(1, Math.min(255, +e.target.value || 255)) })}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <div>
                <Label className="text-[10px] text-muted-foreground">Pulse (ms)</Label>
                <Input
                  type="number" min={50} max={5000} step={50}
                  value={cfg.pulseMs}
                  onChange={e => setCfg({ ...cfg, pulseMs: Math.max(50, Math.min(5000, +e.target.value || 400)) })}
                  className="h-8 text-xs font-mono"
                />
              </div>
              <p className="col-span-2 sm:col-span-4 text-[10px] text-muted-foreground">
                CH01..CH16 → DMX {cfg.startChannel}..{cfg.startChannel + 15} · Universe {cfg.universe} · pulso {cfg.pulseMs}ms @ valor {cfg.fireValue}
              </p>
            </div>
          )}
          {!showCfg && (
            <p className="text-[10px] text-muted-foreground">
              Universe {cfg.universe} · DMX {cfg.startChannel}..{cfg.startChannel + 15} · pulso {cfg.pulseMs}ms · pkts {link.stats.sent}↑/{link.stats.received}↓
            </p>
          )}
        </section>

        {/* Real Mode Gate */}
        {mode !== 'real_operation' && (
          <div className="rounded-lg border-2 border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1">
                <p className="text-sm font-bold text-amber-100">
                  Modo <span className="uppercase">{modeLabel[mode]}</span> — disparo DMX bloqueado
                </p>
                <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                  Ative <span className="font-bold text-red-300">DISPARO REAL</span> apenas com perímetro
                  seguro, continuidade verificada, bridge Art-Net conectada e E-STOP acessível.
                  Frames DMX só saem quando o link está <span className="text-emerald-300">DMX LIVE</span>.
                </p>
              </div>
            </div>
            <Button
              onClick={enterRealMode}
              variant="destructive"
              className="w-full min-h-[52px] text-sm font-black tracking-wider"
            >
              <ShieldAlert className="w-4 h-4 mr-2" aria-hidden="true" /> ATIVAR MODO DISPARO REAL
            </Button>
          </div>
        )}

        {mode === 'real_operation' && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/5 p-3 flex items-center gap-3">
            <RadioTower className="w-5 h-5 text-red-400 animate-pulse" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black text-red-200 uppercase tracking-wider">
                Interlocks físicos ligados · DMX {link.state === 'connected' ? 'AO VIVO' : 'SEM LINK'}
              </p>
              <p className="text-[10px] text-muted-foreground">
                Hold-{cfg.holdMs}ms para disparar · pulso {cfg.pulseMs}ms · E-STOP global no topo direito.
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

        {/* Transport */}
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
              <Play className="w-5 h-5 mr-1" aria-hidden="true" /> PLAY
            </Button>
            <Button
              onClick={handlePause}
              disabled={!isPlaying}
              variant="outline"
              className="min-h-[56px] font-bold border-amber-500/40 text-amber-200 hover:bg-amber-500/10"
            >
              <Pause className="w-5 h-5 mr-1" aria-hidden="true" /> PAUSE
            </Button>
            <Button
              onClick={handleStop}
              variant="outline"
              className="min-h-[56px] font-bold border-border/40"
            >
              <Square className="w-5 h-5 mr-1" aria-hidden="true" /> STOP
            </Button>
          </div>
        </section>

        {/* Continuity */}
        <section className="rounded-lg border border-border/40 bg-card/40 p-3 space-y-2">
          <h2 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <RefreshCw className="w-3 h-3" aria-hidden="true" /> Continuidade · FXK16 (4×8)
          </h2>
          <ContinuityMatrix />
        </section>

        {/* Cues */}
        <section className="rounded-lg border border-border/40 bg-card/40 p-3 space-y-2">
          <h2 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <Flame className="w-3 h-3" aria-hidden="true" /> Cues · Hold-to-Fire ({cfg.holdMs}ms · broadcast 16ch)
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
                  duration={cfg.holdMs}
                  label={cue.label || `T+${cue.time.toFixed(1)}s`}
                  sub={`T+${cue.time.toFixed(2)}s`}
                  disabled={!canFire}
                  onFire={() => fireCue(cue.id, cue.label, cue.time)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Showven Devices — device-aware (safety CH + real duration) */}
        <section className="rounded-lg border border-orange-500/30 bg-orange-500/5 p-3 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-[10px] font-black uppercase tracking-wider text-orange-200 flex items-center gap-2">
              <Flame className="w-3 h-3" aria-hidden="true" /> Showven Devices · safety CH + duration real
            </h2>
            <Badge variant="outline" className="text-[10px] font-mono border-orange-500/40 text-orange-200">
              {showvenChannels.length} devices
            </Badge>
            {Object.keys(activePulses).length > 0 && (
              <Badge variant="outline" className="text-[10px] font-mono border-red-500/60 text-red-200 animate-pulse gap-1">
                <Zap className="w-3 h-3" aria-hidden="true" /> {Object.keys(activePulses).length} FIRING
              </Badge>
            )}
            <Button
              onClick={disarmAllSfx}
              disabled={showvenChannels.length === 0}
              variant="outline"
              size="sm"
              className="ml-auto h-7 text-[10px] font-mono border-amber-500/60 text-amber-200 hover:bg-amber-500/15"
            >
              <ShieldAlert className="w-3 h-3 mr-1" aria-hidden="true" /> DISARM SFX
            </Button>
          </div>

          {showvenChannels.length === 0 ? (
            <p className="text-[11px] text-muted-foreground py-4 text-center">
              Nenhum device Showven configurado. Adicione no Equipment Panel.
            </p>
          ) : (
            <div className="space-y-3">
              {SFX_TYPES
                .filter(t => showvenChannels.some(c => c.type === t.key))
                .sort((a, b) => {
                  // safety-critical (spark/flame) first, then blast (co2/cryo), then rest
                  const rank = (k: SFXType) => (k === 'spark' || k === 'flame') ? 0 : (k === 'co2' || k === 'cryo') ? 1 : 2;
                  return rank(a.key) - rank(b.key);
                })
                .map(t => {
                const devices = showvenChannels.filter(c => c.type === t.key);
                const profile = SHOWVEN_PROFILES[t.key];
                const Icon = t.icon;
                const isSafetyCritical = !!profile.safetyOffset;
                const activeInFamily = devices.filter(d => activePulses[d.id]).length;
                const armedDevs = devices.filter(d => d.enabled && !d.locked).length;
                return (
                  <div key={t.key} className={cn(
                    'rounded-md border p-2 space-y-2',
                    isSafetyCritical ? 'border-red-500/30 bg-red-500/5' : 'border-border/30 bg-card/30',
                  )}>
                    <div className="space-y-1.5 text-[10px] font-mono">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: t.color }} aria-hidden="true" />
                        <span className="font-bold text-xs" style={{ color: t.color }}>{profile.label}</span>
                        {isSafetyCritical && (
                          <Badge variant="outline" className="h-4 px-1 text-[9px] font-black border-red-500/60 text-red-200">
                            <span aria-hidden="true">⚠ </span>SAFETY
                          </Badge>
                        )}
                        <span className="ml-auto text-muted-foreground shrink-0">
                          {armedDevs}/{devices.length}
                          {activeInFamily > 0 && <span className="text-red-300"> · {activeInFamily}🔥</span>}
                        </span>
                        <Button
                          onClick={() => fireShowvenFamily(t.key)}
                          disabled={!canFire || armedDevs === 0}
                          variant="outline"
                          size="sm"
                          className="h-6 px-2 text-[9px] font-mono border-orange-500/60 text-orange-200 hover:bg-orange-500/15 shrink-0"
                        >
                          FIRE ALL
                        </Button>
                      </div>
                      <p className="text-muted-foreground text-[10px] leading-tight">{profile.note}</p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                      {devices.map(dev => {
                        const pulse = activePulses[dev.id];
                        const remaining = pulse ? Math.max(0, pulse.endsAt - Date.now()) : 0;
                        const pulseProgress = pulse ? 1 - (remaining / pulse.durMs) : 0;
                        const durMs = dev.duration ?? profile.pulseMs;
                        const intensity = dev.intensity ?? profile.primaryValue;
                        const disabled = !canFire || !dev.enabled || dev.locked;
                        return (
                          <div key={dev.id} className="relative">
                            <HoldFireButton
                              variant="cue"
                              duration={cfg.holdMs}
                              label={dev.name}
                              sub={`U${dev.dmxUniverse}·CH${dev.dmxAddress}·${durMs}ms·${intensity}/255`}
                              disabled={disabled}
                              onFire={() => fireShowvenDevice(dev)}
                            />
                            {pulse && (
                              <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-red-500 bg-red-500/10 flex flex-col items-center justify-center gap-0.5">
                                <span className="text-[9px] font-black text-red-100 tracking-widest animate-pulse">FIRING</span>
                                <span className="text-[10px] font-mono font-black text-red-100">{(remaining / 1000).toFixed(1)}s</span>
                                <div className="absolute inset-x-1 bottom-1 h-1 rounded-full bg-red-950/60 overflow-hidden">
                                  <div className="h-full bg-red-400" style={{ width: `${pulseProgress * 100}%` }} />
                                </div>
                              </div>
                            )}
                            {!dev.enabled && !pulse && (
                              <div className="pointer-events-none absolute top-1 right-1 text-[8px] font-mono px-1 rounded bg-muted/60 text-muted-foreground">
                                OFF
                              </div>
                            )}
                            {dev.locked && !pulse && (
                              <div className="pointer-events-none absolute top-1 right-1 text-[8px] font-mono px-1 rounded bg-amber-500/30 text-amber-100">
                                LOCK
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <p className="text-[10px] text-muted-foreground pt-1">
            SPARKULAR: CH2 safety=255 antes de CH1 height. cFLAMER: CH2 compression=245 (2CH-N). CO₂/CRYO: blast 500ms.
            Safety é zerada com o primary no fail-safe. <b>DISARM SFX</b> zera só devices Showven (sem E-STOP global).
            <b>FIRE ALL</b> escalona 80ms entre devices da mesma família.
          </p>
        </section>


        {/* Manual DMX Channels */}
        <section className="rounded-lg border border-border/40 bg-card/40 p-3 space-y-2">
          <h2 className="text-[10px] font-black uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <Zap className="w-3 h-3" aria-hidden="true" /> Canais Manuais · CH01–CH16 → DMX {cfg.startChannel}..{cfg.startChannel + 15}
          </h2>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {Array.from({ length: 16 }, (_, i) => i + 1).map(ch => (
              <HoldFireButton
                key={ch}
                variant="channel"
                duration={cfg.holdMs}
                label={String(ch).padStart(2, '0')}
                sub={`D${cfg.startChannel + ch - 1}`}
                disabled={!canFire}
                onFire={() => fireChannel(ch)}
              />
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground pt-1">
            Cada FIRE envia frame Art-Net · valor {cfg.fireValue} por {cfg.pulseMs}ms · retorno a 0 automático.
            Requer FXK16 pareado + bridge Art-Net conectada + continuidade OK.
          </p>
        </section>

        {/* E-STOP inline — só quando não há barra sticky (fora do modo real) */}
        {mode !== 'real_operation' && (
          <section className="pt-2">
            <Button
              onClick={eStop}
              variant="destructive"
              className="w-full min-h-[64px] text-base font-black tracking-widest"
            >
              <ShieldAlert className="w-6 h-6 mr-2" aria-hidden="true" /> E-STOP · ZERAR DMX
            </Button>
            <p className="text-[10px] text-muted-foreground text-center mt-2">
              E-STOP zera todos os 512 canais do universe {cfg.universe} · broadcast 3× · auditado no Black Box.
            </p>
          </section>
        )}
      </div>

      {/* Sticky bottom E-STOP — thumb-zone em modo real */}
      {mode === 'real_operation' && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-red-500/60 bg-[#050810]/95 backdrop-blur-md p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <div className="max-w-5xl mx-auto">
            <Button
              onClick={eStop}
              variant="destructive"
              className="w-full min-h-[60px] text-base font-black tracking-widest shadow-lg shadow-red-500/30"
              aria-label="E-STOP: zerar todos os canais DMX e parar o show"
            >
              <ShieldAlert className="w-6 h-6 mr-2" aria-hidden="true" /> E-STOP · ZERAR DMX
            </Button>
          </div>
        </div>
      )}
    </div>

  );
}
