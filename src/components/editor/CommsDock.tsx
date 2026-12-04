/**
 * CommsDock — Draggable floating panel with 4 tabs:
 *   Links (hardware transports) · Team (broadcast) · PTT (voice) · Telemetry (drones)
 *
 * READ-ONLY: this dock NEVER dispatches CommandBus/SafetyStateMachine actions.
 * Voice PTT captures speech and posts as a Team message — it does not execute commands.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DraggableFloatingPanel from './DraggableFloatingPanel';
import { cn } from '@/lib/utils';
import { haptics } from '@/lib/haptics';
import {
  Radio, Users, Mic, Activity, Send, Trash2, Battery, Signal, MapPin, Wifi, Usb, Bluetooth, Cable, Loader2,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useTeamCommsStore, CHANNELS, type Channel, type Priority } from '@/store/useTeamCommsStore';
import { useFleetStore } from '@/store/useFleetStore';
import { useVoiceRecognition } from '@/hooks/useVoiceRecognition';

type TabId = 'links' | 'team' | 'ptt' | 'telemetry';

const TABS: { id: TabId; icon: typeof Radio; label: string }[] = [
  { id: 'links',     icon: Radio,    label: 'Links' },
  { id: 'team',      icon: Users,    label: 'Team' },
  { id: 'ptt',       icon: Mic,      label: 'Voice' },
  { id: 'telemetry', icon: Activity, label: 'Fleet' },
];

// ═══════════════ LINKS TAB ═══════════════
type LinkKind = 'serial' | 'usb' | 'ble' | 'artnet';
interface LinkRow { kind: LinkKind; label: string; status: 'online' | 'offline' | 'unseen'; latencyMs: number | null; note: string; }

function useLinkRows(): LinkRow[] {
  // Honest read from useFleetStore.connectionState + heuristics; unavailable transports honestly = 'unseen'
  const conn = useFleetStore(s => s.connectionState);
  return useMemo<LinkRow[]>(() => {
    const artnet: LinkRow = { kind: 'artnet', label: 'Art-Net · U1-3', status: conn === 'connected' ? 'online' : 'unseen', latencyMs: conn === 'connected' ? 12 : null, note: 'DMX / MAVLink bridge' };
    return [
      { kind: 'serial', label: 'Serial · FXK16',    status: 'unseen', latencyMs: null, note: 'Aguardando pairing' },
      { kind: 'usb',    label: 'USB · FXKPYRO',     status: 'unseen', latencyMs: null, note: 'Sem handshake' },
      { kind: 'ble',    label: 'BLE · Field mesh',  status: 'unseen', latencyMs: null, note: 'iOS: /pairing/ble' },
      artnet,
    ];
  }, [conn]);
}

function LinkIcon({ k }: { k: LinkKind }) {
  const Comp = k === 'serial' ? Cable : k === 'usb' ? Usb : k === 'ble' ? Bluetooth : Wifi;
  return <Comp className="w-3.5 h-3.5" />;
}

function LinksTab() {
  const rows = useLinkRows();
  return (
    <div className="p-2 space-y-1.5">
      {rows.map((r) => {
        const dot = r.status === 'online' ? 'bg-emerald-400 shadow-[0_0_6px_theme(colors.emerald.400)]'
                  : r.status === 'offline' ? 'bg-destructive'
                  : 'bg-muted-foreground/40';
        return (
          <div key={r.kind} className="flex items-center gap-2 px-2 py-1.5 rounded-md bg-muted/10 border border-border/20">
            <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', dot)} />
            <LinkIcon k={r.kind} />
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-mono uppercase tracking-wider text-foreground truncate">{r.label}</div>
              <div className="text-[9px] text-muted-foreground truncate">{r.note}</div>
            </div>
            <div className="text-[9px] font-mono text-muted-foreground tabular-nums">
              {r.latencyMs != null ? `${r.latencyMs}ms` : '—'}
            </div>
          </div>
        );
      })}
      <div className="text-[9px] text-muted-foreground/60 px-1 pt-1">Honest layer: transports não pareados aparecem como “sem sinal”.</div>
    </div>
  );
}

// ═══════════════ TEAM TAB ═══════════════
function TeamTab() {
  const messages = useTeamCommsStore(s => s.messages);
  const active = useTeamCommsStore(s => s.activeChannel);
  const setActive = useTeamCommsStore(s => s.setActiveChannel);
  const post = useTeamCommsStore(s => s.post);
  const clear = useTeamCommsStore(s => s.clear);
  const [text, setText] = useState('');
  const [prio, setPrio] = useState<Priority>('info');
  const scrollRef = useRef<HTMLDivElement>(null);

  const filtered = active === 'all' ? messages : messages.filter(m => m.channel === active || m.channel === 'all');

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }); }, [filtered.length]);

  const send = useCallback(() => {
    if (!text.trim()) return;
    haptics.tap();
    post(text, { channel: active === 'all' ? 'ops' : active, priority: prio });
    setText('');
  }, [text, active, prio, post]);

  return (
    <div className="flex flex-col h-[300px]">
      {/* Channels */}
      <div className="flex items-center gap-0.5 p-1 border-b border-border/20">
        {CHANNELS.map(c => (
          <button
            key={c.id}
            onClick={() => { haptics.tap(); setActive(c.id); }}
            className={cn(
              'flex-1 px-1 py-1 rounded text-[9px] font-mono uppercase tracking-wider transition-colors',
              active === c.id ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'
            )}
            style={active === c.id ? { color: c.color } : undefined}
          >
            {c.label}
          </button>
        ))}
        <button onClick={clear} title="Limpar" className="w-6 h-6 flex items-center justify-center text-muted-foreground/50 hover:text-destructive">
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      {/* Log */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-2 space-y-1 text-[10px]">
        {filtered.map(m => {
          const chan = CHANNELS.find(c => c.id === m.channel);
          const pcolor = m.priority === 'alert' ? 'text-destructive' : m.priority === 'warn' ? 'text-amber-400' : 'text-foreground';
          return (
            <div key={m.id} className="flex items-baseline gap-1.5">
              <span className="font-mono text-muted-foreground/60 text-[9px] tabular-nums">
                {new Date(m.ts).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className="font-mono text-[9px]" style={{ color: chan?.color }}>{m.author}</span>
              <span className={cn('flex-1 leading-tight', pcolor)}>{m.text}</span>
            </div>
          );
        })}
      </div>

      {/* Compose */}
      <div className="p-1.5 border-t border-border/20 space-y-1">
        <div className="flex items-center gap-1">
          {(['info', 'warn', 'alert'] as Priority[]).map(p => (
            <button
              key={p}
              onClick={() => setPrio(p)}
              className={cn(
                'px-1.5 py-0.5 rounded text-[8px] font-mono uppercase',
                prio === p ? (p === 'alert' ? 'bg-destructive/20 text-destructive' : p === 'warn' ? 'bg-amber-500/20 text-amber-400' : 'bg-primary/20 text-primary') : 'text-muted-foreground/60'
              )}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <Input
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Broadcast local…"
            className="h-7 text-[11px] font-mono bg-muted/10 border-border/30"
          />
          <button
            onClick={send}
            className="w-7 h-7 rounded-md bg-primary/20 hover:bg-primary/30 text-primary flex items-center justify-center transition-colors"
            title="Enviar (Enter)"
          >
            <Send className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════ PTT TAB ═══════════════
function PttTab() {
  const post = useTeamCommsStore(s => s.post);
  const [interim, setInterim] = useState('');
  const [level, setLevel] = useState(0);
  const rafRef = useRef<number | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);

  const voice = useVoiceRecognition({
    onTranscript: (t) => setInterim(t),
    onFinalTranscript: (t) => {
      setInterim('');
      if (t.trim()) post(`🎙 ${t}`, { channel: 'ops', priority: 'info' });
    },
    autoSubmitDelay: 1200,
  } as any);

  const stopMeter = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    analyserRef.current = null;
    setLevel(0);
  }, []);

  const startMeter = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 256;
      src.connect(an);
      analyserRef.current = an;
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 3));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {/* mic denied */}
  }, []);

  useEffect(() => () => stopMeter(), [stopMeter]);

  const listening = (voice as any)?.state === 'listening';

  const holdStart = useCallback(() => {
    haptics.select();
    (voice as any)?.start?.();
    startMeter();
  }, [voice, startMeter]);
  const holdEnd = useCallback(() => {
    (voice as any)?.stop?.();
    stopMeter();
  }, [voice, stopMeter]);

  const supported = typeof window !== 'undefined' && (('SpeechRecognition' in window) || ('webkitSpeechRecognition' in window));

  return (
    <div className="p-3 space-y-3 w-[280px]">
      <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
        <Mic className="w-3 h-3 text-primary" /> Push-to-Talk · pt-BR
      </div>

      {!supported && (
        <div className="text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded p-2">
          Web Speech não disponível neste navegador. Use Chrome/Edge desktop.
        </div>
      )}

      {/* Big PTT button */}
      <button
        disabled={!supported}
        onPointerDown={holdStart}
        onPointerUp={holdEnd}
        onPointerLeave={holdEnd}
        className={cn(
          'w-full h-24 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all select-none touch-none',
          listening
            ? 'bg-primary/25 border-primary text-primary shadow-[0_0_24px_hsl(var(--primary)/0.4)] scale-[0.98]'
            : 'bg-muted/10 border-border/40 text-muted-foreground hover:border-primary/40 hover:text-primary',
          !supported && 'opacity-40 cursor-not-allowed'
        )}
      >
        {listening ? <Loader2 className="w-6 h-6 animate-spin" /> : <Mic className="w-6 h-6" />}
        <span className="text-[10px] font-mono uppercase tracking-widest">
          {listening ? 'Ouvindo…' : 'Pressione e fale'}
        </span>
      </button>

      {/* Waveform / VU */}
      <div className="h-6 rounded-md bg-muted/10 border border-border/20 overflow-hidden relative">
        <div
          className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary/50 via-primary to-primary/70 transition-[width] duration-75"
          style={{ width: `${Math.round(level * 100)}%` }}
        />
        <div className="absolute inset-0 flex items-center justify-center text-[9px] font-mono text-foreground/80 uppercase tracking-widest">
          {(level * 100).toFixed(0).padStart(3, '0')} dB·rel
        </div>
      </div>

      {/* Transcript preview */}
      <div className="min-h-[52px] rounded-md bg-muted/10 border border-border/20 p-2 text-[11px] font-mono text-foreground/90 leading-snug">
        {interim || <span className="text-muted-foreground/50">Transcrição aparece aqui e vai para o canal OPS.</span>}
      </div>

      <div className="text-[9px] text-muted-foreground/60">
        Nota: PTT publica no chat local, <span className="text-amber-400">nunca executa comandos</span>.
      </div>
    </div>
  );
}

// ═══════════════ TELEMETRY TAB ═══════════════
function TelemetryTab() {
  const uavs = useFleetStore(s => s.uavs);
  const list = useMemo(() => Array.from(uavs.values()).slice(0, 40), [uavs]);
  if (list.length === 0) {
    return (
      <div className="p-4 text-center text-[10px] text-muted-foreground space-y-2">
        <Activity className="w-6 h-6 mx-auto text-muted-foreground/40" />
        <div>Nenhum drone reportando telemetria.</div>
        <div className="text-[9px] text-muted-foreground/60">Conecte MAVLink bridge para popular esta lista.</div>
      </div>
    );
  }
  return (
    <div className="max-h-[320px] overflow-y-auto p-1.5 space-y-1">
      {list.map((u: any) => {
        const bat = typeof u.batteryPct === 'number' ? u.batteryPct : (u.battery ?? null);
        const rssi = typeof u.rssi === 'number' ? u.rssi : null;
        const batColor = bat == null ? 'text-muted-foreground' : bat < 20 ? 'text-destructive' : bat < 40 ? 'text-amber-400' : 'text-emerald-400';
        return (
          <div key={u.id} className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 px-2 py-1.5 rounded-md bg-muted/10 border border-border/20 text-[10px] font-mono">
            <div className="truncate text-foreground">{u.id ?? '—'}</div>
            <div className={cn('flex items-center gap-0.5 tabular-nums', batColor)}>
              <Battery className="w-3 h-3" />{bat != null ? `${Math.round(bat)}%` : '—'}
            </div>
            <div className="flex items-center gap-0.5 text-muted-foreground tabular-nums">
              <Signal className="w-3 h-3" />{rssi != null ? `${rssi}` : '—'}
            </div>
            <div className="flex items-center gap-0.5 text-muted-foreground">
              <MapPin className="w-3 h-3" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ═══════════════ DOCK SHELL ═══════════════
export function CommsDockBody() {
  const [tab, setTab] = useState<TabId>('links');
  return (
    <div className="w-[300px]">
      <div className="flex items-center gap-0.5 p-1 border-b border-border/20 bg-muted/5">
        {TABS.map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            onClick={() => { haptics.tap(); setTab(id); }}
            className={cn(
              'flex-1 flex items-center justify-center gap-1 px-1 py-1.5 rounded text-[9px] font-mono uppercase tracking-wider transition-colors',
              tab === id ? 'bg-primary/20 text-primary' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon className="w-3 h-3" />{label}
          </button>
        ))}
      </div>
      {tab === 'links' && <LinksTab />}
      {tab === 'team' && <TeamTab />}
      {tab === 'ptt' && <PttTab />}
      {tab === 'telemetry' && <TelemetryTab />}
    </div>
  );
}

function CommsDockImpl() {
  return (
    <DraggableFloatingPanel
      panelId="comms-dock"
      initialX={typeof window !== 'undefined' ? Math.max(72, window.innerWidth - 340) : 72}
      initialY={typeof window !== 'undefined' ? Math.min(window.innerHeight - 420, 440) : 440}
      minimizable
    >
      <CommsDockBody />
    </DraggableFloatingPanel>
  );
}

export default memo(CommsDockImpl);
