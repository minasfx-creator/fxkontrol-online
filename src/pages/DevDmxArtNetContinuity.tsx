/**
 * ─── /dev/dmx-artnet-continuity ─────────────────────────────────────
 * Real DMX signal test via Art-Net WebSocket bridge + read-only
 * continuity sweep through CD4051 mux adapter.
 *
 * READ-ONLY: sends low DMX values (test level) and does NOT arm/fire.
 * Purpose: prove that Art-Net frames leave the browser AND that the
 * expected physical channels close continuity within the sweep window.
 */

import { useEffect, useRef, useState } from 'react';
import { artNetBridge, type ArtNetState } from '@/core/protocols/ArtNetBridge';
import { muxReaderAdapter } from '@/core/hardware/adapters/MuxReaderAdapterCD4051';
import { blackbox } from '@/core/reliability/blackBoxRecorder';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Activity, Radio, Play, Square, ShieldCheck } from 'lucide-react';

type SweepState = 'idle' | 'running' | 'done' | 'aborted';

interface SweepReading {
  channel: number;
  sentValue: number;
  muxState: 'ok' | 'open' | 'short' | 'unknown';
  raw: number;
  atMs: number;
}

const DEFAULT_WS = 'ws://localhost:6455';
const CHANNEL_COUNT = 16;
const TEST_LEVEL = 32;   // low, non-firing DMX value
const STEP_MS = 250;

export default function DevDmxArtNetContinuity() {
  const [wsUrl, setWsUrl] = useState<string>(() => localStorage.getItem('fxk.dev.artnet.ws') || DEFAULT_WS);
  const [universe, setUniverse] = useState<number>(() => Number(localStorage.getItem('fxk.dev.artnet.universe') || 0));
  const [artState, setArtState] = useState<ArtNetState>(artNetBridge.getState());
  const [sweep, setSweep] = useState<SweepState>('idle');
  const [currentCh, setCurrentCh] = useState<number>(0);
  const [readings, setReadings] = useState<SweepReading[]>([]);
  const [stats, setStats] = useState(artNetBridge.getStats());
  const abortRef = useRef(false);

  useEffect(() => artNetBridge.onChange(setArtState), []);
  useEffect(() => {
    const iv = setInterval(() => setStats(artNetBridge.getStats()), 500);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    localStorage.setItem('fxk.dev.artnet.ws', wsUrl);
    localStorage.setItem('fxk.dev.artnet.universe', String(universe));
  }, [wsUrl, universe]);

  function connect() { artNetBridge.connect(wsUrl); }
  function disconnect() { artNetBridge.disconnect(); }

  async function runSweep() {
    if (artState !== 'connected') return;
    abortRef.current = false;
    setSweep('running');
    setReadings([]);
    blackbox.record('cmd', `DMX/Continuity sweep START universe=${universe} level=${TEST_LEVEL} chs=${CHANNEL_COUNT}`);

    const frame = new Uint8Array(512);
    const t0 = performance.now();
    const collected: SweepReading[] = [];

    for (let ch = 1; ch <= CHANNEL_COUNT; ch++) {
      if (abortRef.current) { setSweep('aborted'); return; }
      setCurrentCh(ch);

      // Isolate: only ch is at test level.
      frame.fill(0);
      frame[ch - 1] = TEST_LEVEL;
      artNetBridge.sendDmx(universe, frame);

      // Let signal propagate + fixture continuity settle.
      await new Promise(r => setTimeout(r, STEP_MS));

      // Read mux (index is 0-based, DMX ch 1 → mux 0).
      muxReaderAdapter.pollTelemetry();
      const muxCh = muxReaderAdapter.getAllChannels()[ch - 1];
      const reading: SweepReading = {
        channel: ch,
        sentValue: TEST_LEVEL,
        muxState: (muxCh?.state ?? 'unknown') as SweepReading['muxState'],
        raw: muxCh?.raw_value ?? 0,
        atMs: Math.round(performance.now() - t0),
      };
      collected.push(reading);
      setReadings([...collected]);
    }

    // Blackout after sweep.
    frame.fill(0);
    artNetBridge.sendDmx(universe, frame);
    setSweep('done');
    setCurrentCh(0);
    blackbox.record('cmd', `DMX/Continuity sweep DONE ${collected.filter(r => r.muxState === 'ok').length}/${CHANNEL_COUNT} ok`);
  }

  function abort() {
    abortRef.current = true;
    const frame = new Uint8Array(512);
    artNetBridge.sendDmx(universe, frame);
    blackbox.record('emergency', 'DMX/Continuity sweep ABORT');
  }

  const okCount = readings.filter(r => r.muxState === 'ok').length;

  return (
    <div className="min-h-[100dvh] bg-background text-foreground p-6 space-y-6">
      <header className="flex items-center gap-3">
        <Radio className="w-5 h-5 text-cyan-400" />
        <h1 className="text-ds-h3 font-bold">DMX Real · Art-Net + Continuity Sweep</h1>
        <span className="ml-auto flex items-center gap-2 ds-mono text-xs">
          <span className={cn(
            'w-2.5 h-2.5 rounded-full',
            artState === 'connected' ? 'bg-emerald-400' :
            artState === 'connecting' ? 'bg-amber-400 animate-pulse' :
            artState === 'error' ? 'bg-red-500' : 'bg-muted-foreground/40'
          )} />
          {artState.toUpperCase()}
        </span>
      </header>

      <section className="rounded-lg border border-border/40 bg-card/40 p-4 grid gap-3 md:grid-cols-3">
        <div>
          <Label className="text-xs">Art-Net WebSocket bridge</Label>
          <Input value={wsUrl} onChange={e => setWsUrl(e.target.value)}
            placeholder="ws://host:6455" className="ds-mono" />
        </div>
        <div>
          <Label className="text-xs">Universe (0-based Art-Net)</Label>
          <Input type="number" min={0} max={32767} value={universe}
            onChange={e => setUniverse(Number(e.target.value))} className="ds-mono" />
        </div>
        <div className="flex items-end gap-2">
          {artState !== 'connected' ? (
            <Button onClick={connect} className="flex-1">Connect</Button>
          ) : (
            <Button variant="secondary" onClick={disconnect} className="flex-1">Disconnect</Button>
          )}
        </div>
      </section>

      <section className="rounded-lg border border-border/40 bg-card/40 p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span className="text-xs ds-mono text-muted-foreground">
            Test level fixo em <b className="text-foreground">{TEST_LEVEL}/255</b> ·
            passos de <b className="text-foreground">{STEP_MS}ms</b> · blackout automático ao fim ·
            NÃO arma / NÃO dispara.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={runSweep} disabled={artState !== 'connected' || sweep === 'running'} className="gap-2">
            <Play className="w-4 h-4" /> Run sweep (1..{CHANNEL_COUNT})
          </Button>
          <Button onClick={abort} disabled={sweep !== 'running'} variant="destructive" className="gap-2">
            <Square className="w-4 h-4" /> Abort + blackout
          </Button>
          <span className="ml-auto ds-mono text-xs text-muted-foreground">
            packets sent {stats.sent} · recv {stats.received} · nodes {stats.nodes}
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs ds-mono">
          <span className={cn(
            'px-2 py-0.5 rounded',
            sweep === 'running' && 'bg-amber-500/15 text-amber-400',
            sweep === 'done' && 'bg-emerald-500/15 text-emerald-400',
            sweep === 'aborted' && 'bg-red-500/15 text-red-400',
            sweep === 'idle' && 'bg-muted/40 text-muted-foreground',
          )}>
            {sweep.toUpperCase()}
          </span>
          {sweep === 'running' && <span>ch atual: <b>{currentCh}</b></span>}
          {readings.length > 0 && <span className="ml-auto">continuidade OK: {okCount}/{readings.length}</span>}
        </div>
      </section>

      <section className="rounded-lg border border-border/40 bg-card/40 p-4">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-bold ds-mono uppercase">Sweep readings</span>
        </div>
        <div className="grid grid-cols-4 md:grid-cols-8 gap-2">
          {Array.from({ length: CHANNEL_COUNT }, (_, i) => {
            const ch = i + 1;
            const r = readings.find(x => x.channel === ch);
            const active = currentCh === ch && sweep === 'running';
            const color =
              r?.muxState === 'ok' ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-300' :
              r?.muxState === 'open' ? 'border-red-500/60 bg-red-500/10 text-red-300' :
              r?.muxState === 'short' ? 'border-orange-500/60 bg-orange-500/10 text-orange-300' :
              'border-border/40 bg-muted/20 text-muted-foreground';
            return (
              <div key={ch} className={cn(
                'rounded border p-2 ds-mono text-[10px] text-center',
                color,
                active && 'ring-2 ring-cyan-400 animate-pulse',
              )}>
                <div className="text-sm font-bold">CH{ch.toString().padStart(2, '0')}</div>
                <div>{r ? r.muxState.toUpperCase() : '—'}</div>
                <div className="opacity-70">{r ? `raw ${r.raw}` : ''}</div>
              </div>
            );
          })}
        </div>
      </section>

      <p className="text-[10px] ds-mono text-muted-foreground max-w-3xl">
        Bridge esperado: WebSocket que aceite mensagens JSON {`{op:'ArtDmx', uni, seq, data:number[]}`} e as
        encaminhe como ArtDmx UDP 6454 para o node/universo alvo. Sem bridge conectada, o teste marca
        <b> DISCONNECTED</b> e não envia bytes — nenhum estado sintético é simulado.
      </p>
    </div>
  );
}
