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
import { Link } from 'react-router-dom';
import { useProjectStore } from '@/store/useProjectStore';
import { commandBus } from '@/core/command/CommandBus';
import { useWorkMode, setWorkMode, getWorkMode, type WorkMode } from '@/lib/workMode';
import { useHoldToConfirm } from '@/hooks/useHoldToConfirm';
import { useRealFireAuthorization } from '@/hooks/useRealFireAuthorization';
import { blackbox } from '@/core/reliability/blackBoxRecorder';
import { useAuth } from '@/hooks/useAuth';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  Play, Pause, Square, ShieldAlert, Flame,
  Zap, RadioTower, Link2, Link2Off, Settings2,
  Radio, Battery, Cpu, ArrowLeft, Activity,
} from 'lucide-react';


import ContinuityMatrix from '@/components/editor/ContinuityMatrix';
import IgniterTelemetryPanel from '@/components/editor/IgniterTelemetryPanel';
import LiveFiringPanel from '@/components/editor/LiveFiringPanel';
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

  // ── Explicit real-mode gate (autorizado por conta) ───────────────────
  const { authorized: realFireAuthorized, loading: authorizationLoading } = useRealFireAuthorization();
  const { user } = useAuth();

  // Black box ativo enquanto a página de disparo estiver montada (auditoria).
  useEffect(() => {
    blackbox.start();
    return () => blackbox.stop();
  }, []);


  const enterRealMode = useCallback(() => {
    if (getWorkMode() === 'real_operation') return;
    if (!realFireAuthorized) {
      toast.error(
        authorizationLoading
          ? 'Verificando autorização da conta…'
          : 'Conta sem autorização de disparo real. Fale com o administrador.',
        { duration: 4000 },
      );
      blackbox.record('emergency', 'REAL_MODE_DENIED', {
        userId: user?.id ?? null,
        reason: authorizationLoading ? 'authorization-pending' : 'not-authorized',
        ts: Date.now(),
      });
      return;
    }
    setWorkMode('real_operation');
    blackbox.record('state', 'REAL_MODE_ENTERED', {
      userId: user?.id ?? null,
      authorization: 'operator_authorizations.real_fire_enabled',
      ts: Date.now(),
    });
    toast.warning('MODO REAL ativado — interlocks físicos ligados.', { duration: 4000 });
  }, [realFireAuthorized, authorizationLoading, user]);
  const exitRealMode = useCallback(() => {
    setWorkMode('simulation');
    blackbox.record('state', 'REAL_MODE_EXITED', { userId: user?.id ?? null, ts: Date.now() });
    toast.success('Voltou para SIMULAÇÃO — modo seguro.');
  }, [user]);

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

  // ── FX Commander scene selector (visual bank A/B/C/D, cosmetic — 4×128 real console) ─
  const [scene, setScene] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const sceneTint: Record<typeof scene, string> = {
    A: 'text-cyan-300 border-cyan-500/60 bg-cyan-500/10',
    B: 'text-amber-300 border-amber-500/60 bg-amber-500/10',
    C: 'text-emerald-300 border-emerald-500/60 bg-emerald-500/10',
    D: 'text-fuchsia-300 border-fuchsia-500/60 bg-fuchsia-500/10',
  };

  // Dual-band RSSI (cosmetic — driven by real link stats when available)
  const rssi433 = link.state === 'connected' ? 4 : link.state === 'connecting' ? 2 : 0;
  const rssi24  = link.state === 'connected' ? Math.min(4, 1 + (link.stats.sent % 4)) : 0;

  return (
    <div className={cn(
      'min-h-[100dvh] w-full text-foreground',
      'bg-[#050810] bg-[radial-gradient(circle_at_50%_-10%,rgba(0,120,140,0.08),transparent_60%)]',
      mode === 'real_operation' ? 'pb-40' : 'pb-24',
    )}>
      <header className="sr-only">
        <h1>FX Commander · Disparo Offline DMX — FX KONTROL</h1>
        <p>Console de disparo estilo FX Commander Pro, 100% offline via Art-Net.</p>
      </header>

      {/* ─── LCD Cockpit Header — brushed steel + segmented display ─── */}
      <div className="sticky top-0 z-20 border-b-2 border-zinc-800 bg-gradient-to-b from-zinc-900 via-zinc-950 to-black shadow-[0_4px_16px_-4px_rgba(0,0,0,0.8)]">
        <div className="max-w-6xl mx-auto px-3 py-2.5 flex items-center gap-3 flex-wrap">
          {/* Brand plate */}
          <div className="flex items-center gap-2 shrink-0 pr-3 border-r border-zinc-800">
            <Link
              to="/command"
              aria-label="Voltar ao Command Center"
              title="Voltar ao Command Center"
              className="w-9 h-9 rounded-md bg-gradient-to-b from-zinc-800 to-zinc-950 border border-zinc-700 hover:border-cyan-500/60 hover:text-cyan-300 text-zinc-300 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            </Link>
            <div className="w-9 h-9 rounded-md bg-gradient-to-b from-zinc-700 to-zinc-900 border border-zinc-600/60 flex items-center justify-center shadow-inner">
              <Flame className="w-4 h-4 text-orange-400" aria-hidden="true" />
            </div>
            <div className="leading-tight">
              <div className="text-[10px] font-black tracking-[0.15em] text-zinc-200 uppercase">FX Commander</div>
              <div className="text-[8px] font-mono text-zinc-500 tracking-widest">FXK · OFFLINE FIRE · v1.5</div>
            </div>
          </div>

          {/* LCD panel */}
          <div className="flex-1 min-w-0 rounded-md border border-zinc-800 bg-[#001a18] shadow-[inset_0_2px_6px_rgba(0,0,0,0.9),inset_0_-1px_0_rgba(0,255,220,0.05)] px-3 py-1.5 flex items-center gap-4 overflow-x-auto">
            <LCDField label="MODE" value={modeLabel[mode]} accent={mode === 'real_operation' ? 'red' : mode === 'simulation' ? 'cyan' : 'dim'} />
            <LCDField label="LINK" value={linkLabel[link.state]} accent={link.state === 'connected' ? 'green' : link.state === 'error' ? 'red' : 'amber'} />
            <LCDField label="U" value={String(cfg.universe).padStart(3, '0')} accent="cyan" />
            <LCDField label="CH" value={`${String(cfg.startChannel).padStart(3, '0')}·${String(cfg.startChannel + 15).padStart(3, '0')}`} accent="cyan" />
            <LCDField label="HOLD" value={`${cfg.holdMs}ms`} accent="cyan" />
            <LCDField label="PULSE" value={`${cfg.pulseMs}ms`} accent="cyan" />
            <LCDField label="PKT" value={String(link.stats.sent).padStart(5, '0')} accent="dim" />
            <LCDField label="CUES" value={String(sortedCues.length).padStart(3, '0')} accent="dim" />
          </div>

          {/* Dual-band RSSI bars */}
          <div className="flex items-center gap-2 shrink-0 pl-3 border-l border-zinc-800">
            <RSSIBar label="433M" bars={rssi433} />
            <RSSIBar label="2.4G" bars={rssi24} />
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-zinc-800 bg-zinc-950">
              <Battery className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              <span className="text-[9px] font-mono text-emerald-300">{isOnline ? 'NET' : 'LAN'}</span>
            </div>
          </div>
        </div>

        {/* Scene bank strip */}
        <div className="max-w-6xl mx-auto px-3 pb-2 flex items-center gap-2">
          <span className="text-[9px] font-black tracking-widest text-zinc-500 uppercase pr-1">SCENE</span>
          {(['A', 'B', 'C', 'D'] as const).map(s => (
            <button
              key={s}
              type="button"
              onClick={() => setScene(s)}
              className={cn(
                'w-9 h-7 rounded border-2 font-mono font-black text-xs transition-all',
                scene === s
                  ? sceneTint[s] + ' shadow-[0_0_10px_currentColor]'
                  : 'border-zinc-800 bg-zinc-950 text-zinc-600 hover:border-zinc-700 hover:text-zinc-400',
              )}
              aria-pressed={scene === s}
              aria-label={`Selecionar cena ${s}`}
            >
              {s}
            </button>
          ))}
          <div className="flex-1" />
          {Object.keys(activePulses).length > 0 && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded border-2 border-red-500 bg-red-500/15 animate-pulse">
              <Zap className="w-3 h-3 text-red-300" aria-hidden="true" />
              <span className="text-[10px] font-black font-mono text-red-200 tracking-widest">
                FIRING · {Object.keys(activePulses).length}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setShowCfg(v => !v)}
            className="flex items-center gap-1 px-2 py-1 rounded border border-zinc-800 bg-zinc-950 hover:border-cyan-700 hover:bg-cyan-950/30 text-[10px] font-mono text-zinc-400 hover:text-cyan-300"
            aria-expanded={showCfg}
          >
            <Settings2 className="w-3 h-3" aria-hidden="true" /> DMX CFG
          </button>
          {link.state === 'connected' ? (
            <button
              type="button"
              onClick={disconnectBridge}
              className="flex items-center gap-1 px-2 py-1 rounded border border-red-500/40 bg-red-950/30 text-[10px] font-mono text-red-200 hover:bg-red-950/50"
            >
              <Link2Off className="w-3 h-3" aria-hidden="true" /> DISCONNECT
            </button>
          ) : (
            <button
              type="button"
              onClick={connectBridge}
              className="flex items-center gap-1 px-2 py-1 rounded border border-cyan-500/40 bg-cyan-950/40 text-[10px] font-mono text-cyan-200 hover:bg-cyan-950/70"
            >
              <Link2 className="w-3 h-3" aria-hidden="true" /> CONNECT
            </button>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-4 space-y-4">
        {/* DMX Config drawer (compact) */}
        {showCfg && (
          <section className="rounded-md border border-zinc-800 bg-zinc-950/60 p-3">
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
              <div className="col-span-2 sm:col-span-6">
                <Label className="text-[9px] font-black uppercase tracking-widest text-zinc-500">WebSocket URL · bridge Art-Net</Label>
                <Input value={cfg.wsUrl} onChange={e => setCfg({ ...cfg, wsUrl: e.target.value })} className="h-8 text-xs font-mono bg-black/40 border-zinc-800" placeholder="ws://localhost:7893/artnet" />
              </div>
              <ConfigField label="Universe" value={cfg.universe} onChange={v => setCfg({ ...cfg, universe: Math.max(0, Math.min(32767, v)) })} min={0} max={32767} />
              <ConfigField label="Start Ch" value={cfg.startChannel} onChange={v => setCfg({ ...cfg, startChannel: Math.max(1, Math.min(497, v)) })} min={1} max={497} />
              <ConfigField label="Fire Val" value={cfg.fireValue} onChange={v => setCfg({ ...cfg, fireValue: Math.max(1, Math.min(255, v)) })} min={1} max={255} />
              <ConfigField label="Pulse ms" value={cfg.pulseMs} onChange={v => setCfg({ ...cfg, pulseMs: Math.max(50, Math.min(5000, v)) })} min={50} max={5000} step={50} />
              <ConfigField label="Hold ms" value={cfg.holdMs} onChange={v => setCfg({ ...cfg, holdMs: Math.max(300, Math.min(3000, v)) })} min={300} max={3000} step={100} />
            </div>
          </section>
        )}

        {/* ─── SUPER DMX · FX Commander console (main firing surface) ─── */}
        <section
          aria-label="Super DMX · FX Commander"
          className="rounded-md border-2 border-cyan-500/30 bg-gradient-to-b from-cyan-950/10 to-black shadow-[inset_0_1px_0_rgba(0,220,255,0.08),0_8px_24px_-8px_rgba(0,180,220,0.25)] overflow-hidden"
        >
          <div className="flex items-center gap-2 px-3 py-1.5 border-b border-cyan-500/20 bg-black/60">
            <div className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(0,220,255,0.8)] animate-pulse" aria-hidden="true" />
            <span className="text-[10px] font-black tracking-[0.25em] text-cyan-200 uppercase">Super DMX · FX Commander 2.0</span>
            <span className="ml-auto text-[9px] font-mono text-cyan-500/70 tracking-widest uppercase">
              U{cfg.universe} · CH{cfg.startChannel}–{cfg.startChannel + 15} · {link.state.toUpperCase()}
            </span>
          </div>
          <div className="min-h-[560px] bg-[hsl(220_12%_5%)]">
            <LiveFiringPanel standalone initialMode="super_dmx" />
          </div>
        </section>


        {/* Real Mode Gate — key-switch style */}
        {mode !== 'real_operation' && (
          <div className="rounded-md border-2 border-amber-500/50 bg-gradient-to-b from-amber-950/30 to-black p-4 space-y-3 shadow-[inset_0_1px_0_rgba(255,180,0,0.15)]">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-md bg-gradient-to-b from-amber-800 to-amber-950 border border-amber-600/60 flex items-center justify-center shrink-0 shadow-inner">
                <ShieldAlert className="w-5 h-5 text-amber-300" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-black text-amber-100 tracking-wide uppercase">
                  KEY-SWITCH · {modeLabel[mode]} → REAL FIRE
                </p>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed font-mono">
                  Frames DMX permanecem em standby até que o modo real seja armado.
                  Perímetro seguro, continuidade verificada, bridge LINKED e E-STOP acessível.
                </p>
                <p className={cn(
                  'text-[10px] mt-1 font-mono font-bold uppercase tracking-wider',
                  realFireAuthorized ? 'text-emerald-300' : 'text-amber-300',
                )}>
                  {authorizationLoading
                    ? 'Autorização · verificando conta…'
                    : realFireAuthorized
                      ? 'Autorização · conta habilitada para disparo real'
                      : 'Autorização · conta SEM permissão de disparo real'}
                </p>
              </div>
            </div>
            <button
              onClick={enterRealMode}
              disabled={!realFireAuthorized}
              aria-disabled={!realFireAuthorized}
              title={realFireAuthorized ? 'Armar disparo real' : 'Conta sem autorização de disparo real'}
              className={cn(
                `w-full min-h-[56px] rounded-md font-black text-sm tracking-[0.2em] uppercase
                 border-2 text-white transition-all flex items-center justify-center gap-2`,
                realFireAuthorized
                  ? `bg-gradient-to-b from-red-600 to-red-800 hover:from-red-500 hover:to-red-700
                     border-red-400 shadow-[0_4px_0_rgb(127,29,29),0_6px_12px_rgba(220,38,38,0.5)]
                     active:translate-y-[2px] active:shadow-[0_2px_0_rgb(127,29,29)]`
                  : 'bg-zinc-900 border-zinc-700 text-zinc-500 cursor-not-allowed',
              )}
            >
              <ShieldAlert className="w-5 h-5" aria-hidden="true" /> ARM REAL FIRE
            </button>
          </div>
        )}

        {mode === 'real_operation' && (
          <div className="rounded-md border-2 border-red-500/50 bg-gradient-to-r from-red-950/60 via-red-950/30 to-red-950/60 p-3 flex items-center gap-3 shadow-[inset_0_1px_0_rgba(255,0,0,0.15)]">
            <RadioTower className="w-5 h-5 text-red-400 animate-pulse shrink-0" aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black text-red-200 uppercase tracking-widest">
                LIVE · INTERLOCKS ARMED · DMX {link.state === 'connected' ? 'BROADCAST' : 'NO-LINK'}
              </p>
              <p className="text-[10px] text-zinc-400 font-mono">
                Hold-{cfg.holdMs}ms · pulso {cfg.pulseMs}ms · E-STOP global no topo direito.
              </p>
            </div>
            <button
              onClick={exitRealMode}
              className="px-3 py-1.5 rounded border border-amber-500/50 bg-amber-950/40 text-[10px] font-mono font-bold text-amber-200 hover:bg-amber-950/70 uppercase tracking-widest"
            >
              Safe
            </button>
          </div>
        )}

        {/* Transport — chunky mechanical keys */}
        <section className="rounded-md border border-zinc-800 bg-gradient-to-b from-zinc-900/60 to-zinc-950/60 p-3">
          <SectionHeader icon={Play} title="Transport · Show Clock" />
          <div className="grid grid-cols-3 gap-2 mt-2">
            <MechKey onClick={handlePlay} disabled={!canFire || isPlaying} tone="green" icon={Play} label="PLAY" />
            <MechKey onClick={handlePause} disabled={!isPlaying} tone="amber" icon={Pause} label="PAUSE" />
            <MechKey onClick={handleStop} tone="neutral" icon={Square} label="STOP" />
          </div>
        </section>

        {/* Continuity */}
        <section className="rounded-md border border-zinc-800 bg-gradient-to-b from-zinc-900/60 to-zinc-950/60 p-3 space-y-2">
          <SectionHeader icon={Cpu} title="Continuity · FXK16 (4×8)" />
          <ContinuityMatrix />
        </section>

        {/* Telemetria preditiva de impedância */}
        <section className="rounded-md border border-zinc-800 bg-gradient-to-b from-zinc-900/60 to-zinc-950/60 p-3 space-y-2">
          <SectionHeader icon={Activity} title="Impedância · Alerta antecipado" />
          <IgniterTelemetryPanel intervalMs={2000} />
        </section>

        {/* Cue Bank — FX Commander 128-cue style */}
        <section className="rounded-md border border-zinc-800 bg-gradient-to-b from-zinc-900/60 to-zinc-950/60 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <SectionHeader icon={Flame} title={`Cue Bank · Scene ${scene}`} />
            <span className="ml-auto text-[9px] font-mono text-zinc-500 tracking-widest uppercase">
              Hold-{cfg.holdMs}ms · broadcast 16ch
            </span>
          </div>
          {sortedCues.length === 0 ? (
            <div className="border border-dashed border-zinc-800 rounded-md py-8 text-center">
              <p className="text-[11px] text-zinc-600 font-mono uppercase tracking-widest">— empty bank —</p>
              <p className="text-[10px] text-zinc-700 mt-1">Nenhum cue no ShowPlan atual.</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-1.5">
              {sortedCues.map((cue, i) => (
                <CueKey
                  key={cue.id}
                  index={i + 1}
                  scene={scene}
                  duration={cfg.holdMs}
                  label={cue.label || `T+${cue.time.toFixed(1)}s`}
                  time={cue.time}
                  disabled={!canFire}
                  onFire={() => fireCue(cue.id, cue.label, cue.time)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Showven Devices — device-aware */}
        <section className="rounded-md border border-orange-500/30 bg-gradient-to-b from-orange-950/20 to-zinc-950/60 p-3 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <SectionHeader icon={Flame} title="Showven Devices · safety + duration" tone="orange" />
            <span className="text-[10px] font-mono border border-orange-500/40 text-orange-200 px-1.5 py-0.5 rounded">
              {showvenChannels.length} devices
            </span>
            <button
              onClick={disarmAllSfx}
              disabled={showvenChannels.length === 0}
              className="ml-auto flex items-center gap-1 px-2 py-1 rounded border border-amber-500/60 bg-amber-950/30 text-[10px] font-mono font-bold text-amber-200 hover:bg-amber-950/60 disabled:opacity-30 disabled:cursor-not-allowed uppercase tracking-widest"
            >
              <ShieldAlert className="w-3 h-3" aria-hidden="true" /> Disarm SFX
            </button>
          </div>

          {showvenChannels.length === 0 ? (
            <p className="text-[11px] text-zinc-500 py-4 text-center font-mono">
              Nenhum device Showven configurado. Adicione no Equipment Panel.
            </p>
          ) : (
            <div className="space-y-3">
              {SFX_TYPES
                .filter(t => showvenChannels.some(c => c.type === t.key))
                .sort((a, b) => {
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
                      isSafetyCritical ? 'border-red-500/30 bg-red-950/15' : 'border-zinc-800 bg-zinc-950/40',
                    )}>
                      <div className="space-y-1 text-[10px] font-mono">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: t.color }} aria-hidden="true" />
                          <span className="font-black text-xs tracking-wide" style={{ color: t.color }}>{profile.label}</span>
                          {isSafetyCritical && (
                            <span className="h-4 px-1 text-[9px] font-black border border-red-500/60 text-red-200 rounded uppercase">
                              ⚠ safety
                            </span>
                          )}
                          <span className="ml-auto text-zinc-500 shrink-0">
                            {armedDevs}/{devices.length}
                            {activeInFamily > 0 && <span className="text-red-300"> · {activeInFamily}🔥</span>}
                          </span>
                          <button
                            onClick={() => fireShowvenFamily(t.key)}
                            disabled={!canFire || armedDevs === 0}
                            className="h-6 px-2 text-[9px] font-mono font-black border border-orange-500/60 text-orange-200 hover:bg-orange-950/50 disabled:opacity-30 disabled:cursor-not-allowed rounded uppercase tracking-widest"
                          >
                            Fire All
                          </button>
                        </div>
                        <p className="text-zinc-600 text-[10px] leading-tight">{profile.note}</p>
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
                                <div className="pointer-events-none absolute inset-0 rounded-lg border-2 border-red-500 bg-red-500/15 flex flex-col items-center justify-center gap-0.5">
                                  <span className="text-[9px] font-black text-red-100 tracking-widest animate-pulse">FIRING</span>
                                  <span className="text-[10px] font-mono font-black text-red-100">{(remaining / 1000).toFixed(1)}s</span>
                                  <div className="absolute inset-x-1 bottom-1 h-1 rounded-full bg-red-950/60 overflow-hidden">
                                    <div className="h-full bg-red-400" style={{ width: `${pulseProgress * 100}%` }} />
                                  </div>
                                </div>
                              )}
                              {!dev.enabled && !pulse && (
                                <div className="pointer-events-none absolute top-1 right-1 text-[8px] font-mono px-1 rounded bg-zinc-800/80 text-zinc-500">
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
        </section>

        {/* CH01-CH16 Physical Keypad — FX Commander module row */}
        <section className="rounded-md border border-zinc-800 bg-gradient-to-b from-zinc-900/60 to-zinc-950/60 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <SectionHeader icon={Zap} title="Module Row · CH01–CH16" />
            <span className="ml-auto text-[9px] font-mono text-zinc-500 tracking-widest">
              DMX {cfg.startChannel}..{cfg.startChannel + 15} · U{cfg.universe}
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 p-2 rounded-md bg-black/40 border border-zinc-900 shadow-inner">
            {Array.from({ length: 16 }, (_, i) => i + 1).map(ch => (
              <ChannelKey
                key={ch}
                channel={ch}
                dmxCh={cfg.startChannel + ch - 1}
                duration={cfg.holdMs}
                disabled={!canFire}
                onFire={() => fireChannel(ch)}
              />
            ))}
          </div>
          <p className="text-[10px] text-zinc-500 font-mono leading-relaxed">
            Cada FIRE envia frame Art-Net · valor <span className="text-cyan-400">{cfg.fireValue}</span> por{' '}
            <span className="text-cyan-400">{cfg.pulseMs}ms</span> · retorno a 0 automático · LED âmbar = armed · vermelho = firing.
          </p>
        </section>

        {/* Inline E-STOP mushroom (fora do modo real) */}
        {mode !== 'real_operation' && (
          <section className="pt-2">
            <EStopMushroom onClick={eStop} />
            <p className="text-[10px] text-zinc-600 text-center mt-2 font-mono">
              E-STOP zera 512 canais do universe {cfg.universe} · broadcast 3× · Black Box audit.
            </p>
          </section>
        )}
      </div>

      {/* Sticky bottom E-STOP mushroom em modo real */}
      {mode === 'real_operation' && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-red-500/60 bg-gradient-to-t from-black via-zinc-950 to-zinc-900 backdrop-blur-md p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(220,38,38,0.35)]">
          <div className="max-w-6xl mx-auto">
            <EStopMushroom onClick={eStop} large />
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// FX Commander UI primitives (LCD, RSSI, mechanical keys, mushroom)
// ═══════════════════════════════════════════════════════════════════════

function LCDField({ label, value, accent = 'cyan' }: { label: string; value: string; accent?: 'cyan' | 'green' | 'amber' | 'red' | 'dim' }) {
  const color = {
    cyan:  'text-cyan-300 [text-shadow:0_0_6px_rgba(0,220,255,0.6)]',
    green: 'text-emerald-300 [text-shadow:0_0_6px_rgba(16,255,120,0.6)]',
    amber: 'text-amber-300 [text-shadow:0_0_6px_rgba(255,180,0,0.6)]',
    red:   'text-red-400 [text-shadow:0_0_6px_rgba(255,50,50,0.6)] animate-pulse',
    dim:   'text-cyan-500/70',
  }[accent];
  return (
    <div className="flex items-baseline gap-1.5 shrink-0">
      <span className="text-[8px] font-black tracking-[0.15em] text-cyan-800 uppercase">{label}</span>
      <span className={cn('text-[11px] font-mono font-black tabular-nums whitespace-nowrap', color)}>{value}</span>
    </div>
  );
}

function RSSIBar({ label, bars }: { label: string; bars: number }) {
  return (
    <div className="flex items-center gap-1 px-1.5 py-0.5 rounded border border-zinc-800 bg-zinc-950">
      <Radio className="w-3 h-3 text-zinc-500" aria-hidden="true" />
      <span className="text-[8px] font-mono font-black text-zinc-500 tracking-wider">{label}</span>
      <div className="flex items-end gap-[1px] h-3">
        {[1, 2, 3, 4].map(i => (
          <div
            key={i}
            className={cn(
              'w-[3px] rounded-sm transition-all',
              i <= bars ? 'bg-emerald-400 shadow-[0_0_4px_rgba(16,255,120,0.7)]' : 'bg-zinc-800',
            )}
            style={{ height: `${i * 25}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function SectionHeader({ icon: Icon, title, tone = 'zinc' }: { icon: React.ComponentType<{ className?: string }>; title: string; tone?: 'zinc' | 'orange' | 'red' | 'cyan' }) {
  const color = { zinc: 'text-zinc-400', orange: 'text-orange-300', red: 'text-red-300', cyan: 'text-cyan-300' }[tone];
  return (
    <h2 className={cn('text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-2', color)}>
      <Icon className="w-3 h-3" />
      {title}
    </h2>
  );
}

function ConfigField({ label, value, onChange, min, max, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number }) {
  return (
    <div>
      <Label className="text-[9px] font-black uppercase tracking-widest text-zinc-500">{label}</Label>
      <Input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={e => onChange(+e.target.value || min)}
        className="h-8 text-xs font-mono bg-black/40 border-zinc-800 text-cyan-200"
      />
    </div>
  );
}

function MechKey({ onClick, disabled, tone, icon: Icon, label }: { onClick: () => void; disabled?: boolean; tone: 'green' | 'amber' | 'neutral'; icon: React.ComponentType<{ className?: string }>; label: string }) {
  const styles = {
    green: 'from-emerald-500 to-emerald-700 border-emerald-300 shadow-[0_4px_0_rgb(6,78,59),0_6px_10px_rgba(16,185,129,0.4)] active:shadow-[0_2px_0_rgb(6,78,59)] text-white',
    amber: 'from-amber-500 to-amber-700 border-amber-300 shadow-[0_4px_0_rgb(120,53,15),0_6px_10px_rgba(245,158,11,0.4)] active:shadow-[0_2px_0_rgb(120,53,15)] text-white',
    neutral: 'from-zinc-700 to-zinc-900 border-zinc-500 shadow-[0_4px_0_rgb(24,24,27),0_6px_10px_rgba(0,0,0,0.6)] active:shadow-[0_2px_0_rgb(24,24,27)] text-zinc-100',
  }[tone];
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'min-h-[56px] rounded-md font-black text-sm tracking-[0.2em] uppercase',
        'bg-gradient-to-b border-2 flex items-center justify-center gap-2 transition-all',
        'active:translate-y-[2px]',
        disabled ? 'opacity-30 cursor-not-allowed grayscale' : styles,
      )}
    >
      <Icon className="w-5 h-5" aria-hidden="true" /> {label}
    </button>
  );
}

function CueKey({ index, scene, duration, label, time, disabled, onFire }: { index: number; scene: 'A' | 'B' | 'C' | 'D'; duration: number; label: string; time: number; disabled: boolean; onFire: () => void }) {
  const { progress, isHolding, startHold, cancelHold } = useHoldToConfirm({ duration, onConfirm: onFire, hapticOnConfirm: 'fire' });
  const sceneAccent = { A: 'text-cyan-300', B: 'text-amber-300', C: 'text-emerald-300', D: 'text-fuchsia-300' }[scene];
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={disabled ? undefined : startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      aria-label={`Cue ${index} · ${label}`}
      className={cn(
        'relative overflow-hidden rounded-md border-2 min-h-[64px] px-2 py-1.5',
        'flex flex-col items-start justify-between font-mono text-left select-none transition-all',
        'bg-gradient-to-b from-zinc-800 to-zinc-950',
        disabled
          ? 'border-zinc-800 opacity-30 cursor-not-allowed'
          : isHolding
            ? 'border-red-500 shadow-[0_0_16px_rgba(239,68,68,0.6)] scale-[0.97]'
            : 'border-zinc-700 hover:border-red-500/70 hover:shadow-[0_0_10px_rgba(239,68,68,0.35)]',
      )}
    >
      <div className="absolute inset-x-0 bottom-0 bg-red-500/50" style={{ height: `${progress * 100}%` }} aria-hidden />
      <div className="relative z-10 flex items-center justify-between w-full">
        <span className={cn('text-[9px] font-black tracking-widest', sceneAccent)}>
          {scene}·{String(index).padStart(3, '0')}
        </span>
        <span className={cn(
          'w-1.5 h-1.5 rounded-full',
          disabled ? 'bg-zinc-700' : isHolding ? 'bg-red-400 animate-pulse shadow-[0_0_6px_red]' : 'bg-amber-400 shadow-[0_0_4px_orange]',
        )} />
      </div>
      <div className="relative z-10 w-full">
        <div className="text-[10px] font-black text-zinc-100 leading-tight truncate">{label}</div>
        <div className="text-[9px] text-zinc-500 tabular-nums">T+{time.toFixed(2)}s</div>
      </div>
    </button>
  );
}

function ChannelKey({ channel, dmxCh, duration, disabled, onFire }: { channel: number; dmxCh: number; duration: number; disabled: boolean; onFire: () => void }) {
  const { progress, isHolding, startHold, cancelHold } = useHoldToConfirm({ duration, onConfirm: onFire, hapticOnConfirm: 'fire' });
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={disabled ? undefined : startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      aria-label={`Canal ${channel} · DMX ${dmxCh}`}
      className={cn(
        'relative overflow-hidden rounded-md border-2 aspect-square',
        'flex flex-col items-center justify-center gap-0.5 font-mono select-none transition-all',
        'bg-gradient-to-b from-zinc-800 to-zinc-950',
        disabled
          ? 'border-zinc-800 opacity-25 cursor-not-allowed'
          : isHolding
            ? 'border-red-500 shadow-[inset_0_0_16px_rgba(239,68,68,0.5),0_0_12px_rgba(239,68,68,0.6)] scale-[0.95]'
            : 'border-zinc-700 hover:border-amber-500/70 hover:shadow-[0_0_8px_rgba(245,158,11,0.4)]',
      )}
    >
      <div className="absolute inset-x-0 bottom-0 bg-red-500/50" style={{ height: `${progress * 100}%` }} aria-hidden />
      {/* LED corner */}
      <span
        className={cn(
          'absolute top-1 right-1 w-1.5 h-1.5 rounded-full',
          disabled ? 'bg-zinc-800' : isHolding ? 'bg-red-400 animate-pulse shadow-[0_0_6px_red]' : 'bg-amber-400 shadow-[0_0_4px_orange]',
        )}
      />
      <span className="relative z-10 text-lg font-black text-zinc-100 leading-none tabular-nums">{String(channel).padStart(2, '0')}</span>
      <span className="relative z-10 text-[9px] text-zinc-500 tabular-nums">D{dmxCh}</span>
    </button>
  );
}

function EStopMushroom({ onClick, large = false }: { onClick: () => void; large?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="E-STOP: zerar todos os canais DMX e parar o show"
      className={cn(
        'group w-full rounded-md flex items-center justify-center gap-3',
        'bg-gradient-to-b from-red-500 via-red-600 to-red-800',
        'border-4 border-red-300 text-white font-black uppercase tracking-[0.3em]',
        'shadow-[0_6px_0_rgb(127,29,29),0_10px_20px_rgba(220,38,38,0.6),inset_0_2px_0_rgba(255,255,255,0.2)]',
        'active:translate-y-[3px] active:shadow-[0_3px_0_rgb(127,29,29)] transition-all',
        large ? 'min-h-[68px] text-lg' : 'min-h-[64px] text-base',
      )}
    >
      <div className="w-10 h-10 rounded-full bg-gradient-to-b from-red-700 to-red-900 border-2 border-red-300 flex items-center justify-center shadow-inner">
        <ShieldAlert className="w-6 h-6 text-white" aria-hidden="true" />
      </div>
      <span>E-STOP · ZERAR DMX</span>
    </button>
  );
}

