/**
 * ─── /dev/fxk-dmx-test-all ──────────────────────────────────────────
 * FXK DMX — Multi-Transport Test Harness
 *
 * Probes every DMX transport the current environment can reach and
 * reports availability, capability to open, capability to send a
 * single all-zeros frame, and round-trip latency.
 *
 * READ-ONLY: sends only null frames (all channels = 0). Never arms,
 * never fires. Any adapter that closes cleanly returns "SEND OK".
 */

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { Radio, Usb, Wifi, PlugZap, Play, ShieldCheck, RefreshCw } from 'lucide-react';

import { getPlatformCapabilities } from '@/lib/platformCapabilities';
import { listAvailableTransports, describeTransportFailure } from '@/lib/transport/serialBridge';
import {
  DMX_ADAPTERS,
  openDMXOutput,
  sendDMXFrame,
  closeDMXOutput,
  type DMXOutputAdapter,
} from '@/lib/wiredDmxEngine';
import { artNetBridge, type ArtNetState } from '@/core/protocols/ArtNetBridge';
import { blackbox } from '@/core/reliability/blackBoxRecorder';

type ProbeStatus = 'idle' | 'unavailable' | 'probing' | 'ok' | 'fail';

interface TransportResult {
  id: string;
  label: string;
  category: 'serial' | 'usb' | 'native' | 'network';
  icon: 'usb' | 'wifi' | 'plug' | 'radio';
  status: ProbeStatus;
  detail: string;
  latencyMs?: number;
}

const NULL_FRAME = new Uint8Array(512);

export default function DevFxkDmxTestAll() {
  const caps = getPlatformCapabilities();
  const [adapterId, setAdapterId] = useState<string>(DMX_ADAPTERS[0].id);
  const [artWs, setArtWs] = useState<string>(() => localStorage.getItem('fxk.dev.artnet.ws') || 'ws://localhost:6455');
  const [artUniverse, setArtUniverse] = useState<number>(() => Number(localStorage.getItem('fxk.dev.artnet.universe') || 0));
  const [artState, setArtState] = useState<ArtNetState>(artNetBridge.getState());
  const [results, setResults] = useState<TransportResult[]>(() => buildInitial(caps));
  const [busy, setBusy] = useState(false);

  useEffect(() => artNetBridge.onChange(setArtState), []);
  useEffect(() => {
    localStorage.setItem('fxk.dev.artnet.ws', artWs);
    localStorage.setItem('fxk.dev.artnet.universe', String(artUniverse));
  }, [artWs, artUniverse]);

  function patch(id: string, up: Partial<TransportResult>) {
    setResults(prev => prev.map(r => (r.id === id ? { ...r, ...up } : r)));
  }

  const adapter: DMXOutputAdapter = DMX_ADAPTERS.find(a => a.id === adapterId) ?? DMX_ADAPTERS[0];

  async function probeWired(kind: 'web-serial' | 'webusb-ftdi' | 'capacitor-serial') {
    const id = kind;
    const available = listAvailableTransports().includes(kind);
    if (!available) {
      patch(id, { status: 'unavailable', detail: 'transporte indisponível neste dispositivo' });
      return;
    }
    patch(id, { status: 'probing', detail: 'abrindo porta…' });
    const t0 = performance.now();
    try {
      const stream = await openDMXOutput(adapter, { preferredTransport: kind });
      await sendDMXFrame(stream, NULL_FRAME);
      const latency = Math.round(performance.now() - t0);
      await closeDMXOutput(stream);
      patch(id, {
        status: 'ok',
        detail: `SEND OK · adapter=${adapter.name} · via ${stream.link.info.transport}`,
        latencyMs: latency,
      });
      blackbox.record('net', `FXK DMX probe ${kind}: OK ${latency}ms`);
    } catch (e: any) {
      const reason = e?.reason ?? e?.message ?? 'unknown';
      const desc = describeTransportFailure(reason);
      patch(id, { status: 'fail', detail: `${desc.title} — ${desc.hint}` });
      blackbox.record('emergency', `FXK DMX probe ${kind}: FAIL ${reason}`);
    }
  }

  async function probeArtNet() {
    const id = 'art-net';
    patch(id, { status: 'probing', detail: `conectando ${artWs}…` });
    const t0 = performance.now();
    try {
      await new Promise<void>((resolve, reject) => {
        const off = artNetBridge.onChange((s) => {
          if (s === 'connected') { off(); resolve(); }
          if (s === 'error') { off(); reject(new Error('websocket error')); }
        });
        artNetBridge.connect(artWs);
        setTimeout(() => { off(); reject(new Error('timeout 3s')); }, 3000);
      });
      artNetBridge.sendDmx(artUniverse, NULL_FRAME);
      const latency = Math.round(performance.now() - t0);
      patch(id, {
        status: 'ok',
        detail: `SEND OK · universe ${artUniverse} · pkt sent ${artNetBridge.getStats().sent}`,
        latencyMs: latency,
      });
      blackbox.record('net', `FXK DMX probe art-net: OK ${latency}ms`);
    } catch (e: any) {
      patch(id, { status: 'fail', detail: `bridge inacessível — ${e?.message ?? 'erro'}` });
      blackbox.record('emergency', `FXK DMX probe art-net: FAIL ${e?.message}`);
    }
  }

  async function probeAll() {
    setBusy(true);
    setResults(buildInitial(caps));
    // sequential — several transports demand a user gesture and would race
    await probeWired('web-serial');
    await probeWired('webusb-ftdi');
    await probeWired('capacitor-serial');
    await probeArtNet();
    setBusy(false);
  }

  return (
    <div className="min-h-[100dvh] bg-background text-foreground p-6 space-y-6">
      <header className="flex items-center gap-3">
        <Radio className="w-5 h-5 text-cyan-400" />
        <h1 className="text-ds-h3 font-bold">FXK DMX · Multi-Transport Test</h1>
        <span className="ml-auto text-xs ds-mono text-muted-foreground">
          platform {caps.platform} · native {String(caps.isNative)}
        </span>
      </header>

      <section className="rounded-lg border border-border/40 bg-card/40 p-4 grid gap-3 md:grid-cols-3">
        <div>
          <Label className="text-xs">Adapter DMX (wired)</Label>
          <select
            value={adapterId}
            onChange={e => setAdapterId(e.target.value)}
            className="w-full bg-background border border-border/60 rounded px-2 py-1 ds-mono text-sm"
          >
            {DMX_ADAPTERS.map(a => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
        <div>
          <Label className="text-xs">Art-Net WebSocket bridge</Label>
          <Input value={artWs} onChange={e => setArtWs(e.target.value)} className="ds-mono" />
        </div>
        <div>
          <Label className="text-xs">Art-Net universe</Label>
          <Input type="number" min={0} max={32767} value={artUniverse}
            onChange={e => setArtUniverse(Number(e.target.value))} className="ds-mono" />
        </div>
      </section>

      <section className="rounded-lg border border-border/40 bg-card/40 p-4 flex flex-wrap items-center gap-3">
        <ShieldCheck className="w-4 h-4 text-emerald-400" />
        <span className="text-xs ds-mono text-muted-foreground">
          Cada probe envia <b className="text-foreground">1 frame de 512 canais zerados</b>,
          mede round-trip e fecha a porta. NÃO arma / NÃO dispara.
        </span>
        <Button onClick={probeAll} disabled={busy} className="ml-auto gap-2">
          {busy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          Probe all transports
        </Button>
      </section>

      <section className="grid gap-3 md:grid-cols-2">
        {results.map(r => (
          <TransportCard key={r.id} r={r} onRetry={async () => {
            if (r.id === 'art-net') return probeArtNet();
            return probeWired(r.id as any);
          }} />
        ))}
      </section>

      <div className="rounded-lg border border-border/40 bg-card/40 p-4 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs ds-mono">
        <Cap label="Web Serial" ok={caps.hasWebSerial} />
        <Cap label="WebUSB" ok={caps.hasWebUsb} />
        <Cap label="Capacitor Serial" ok={caps.hasCapacitorSerial} />
        <Cap label="Art-Net WS" ok={artState === 'connected'} pending={artState === 'connecting'} />
      </div>

      <p className="text-[10px] ds-mono text-muted-foreground max-w-3xl">
        BLE (FXK16) e sACN receive não aparecem aqui — este harness cobre saída DMX real.
        BLE tem wizard próprio em <code>/pairing/ble</code>; sACN é receive-only em <code>sacnEngine</code>.
      </p>
    </div>
  );
}

function buildInitial(caps: ReturnType<typeof getPlatformCapabilities>): TransportResult[] {
  return [
    { id: 'web-serial', label: 'Web Serial (USB)', category: 'serial', icon: 'usb',
      status: caps.hasWebSerial ? 'idle' : 'unavailable',
      detail: caps.hasWebSerial ? 'pronto para probe' : 'navigator.serial ausente' },
    { id: 'webusb-ftdi', label: 'WebUSB FTDI (fallback)', category: 'usb', icon: 'usb',
      status: caps.hasWebUsb ? 'idle' : 'unavailable',
      detail: caps.hasWebUsb ? 'pronto para probe' : 'navigator.usb ausente' },
    { id: 'capacitor-serial', label: 'Capacitor USB-Serial (Android nativo)', category: 'native', icon: 'plug',
      status: caps.hasCapacitorSerial ? 'idle' : 'unavailable',
      detail: caps.hasCapacitorSerial ? 'plugin detectado' : 'plugin ausente (rodando como PWA/web)' },
    { id: 'art-net', label: 'Art-Net via WebSocket bridge', category: 'network', icon: 'wifi',
      status: 'idle', detail: 'pronto para probe' },
  ];
}

function TransportCard({ r, onRetry }: { r: TransportResult; onRetry: () => void | Promise<void> }) {
  const Icon = r.icon === 'usb' ? Usb : r.icon === 'wifi' ? Wifi : r.icon === 'plug' ? PlugZap : Radio;
  const color =
    r.status === 'ok' ? 'border-emerald-500/50 bg-emerald-500/5' :
    r.status === 'fail' ? 'border-red-500/50 bg-red-500/5' :
    r.status === 'probing' ? 'border-amber-500/50 bg-amber-500/5 animate-pulse' :
    r.status === 'unavailable' ? 'border-muted/40 bg-muted/10 opacity-60' :
    'border-border/40 bg-card/40';
  const badge =
    r.status === 'ok' ? 'bg-emerald-500/20 text-emerald-300' :
    r.status === 'fail' ? 'bg-red-500/20 text-red-300' :
    r.status === 'probing' ? 'bg-amber-500/20 text-amber-300' :
    r.status === 'unavailable' ? 'bg-muted/30 text-muted-foreground' :
    'bg-muted/30 text-muted-foreground';
  return (
    <div className={cn('rounded-lg border p-4 space-y-2', color)}>
      <div className="flex items-center gap-2">
        <Icon className="w-4 h-4 text-cyan-400" />
        <span className="text-sm font-bold">{r.label}</span>
        <span className={cn('ml-auto px-2 py-0.5 rounded text-[10px] ds-mono uppercase', badge)}>
          {r.status}
        </span>
      </div>
      <div className="text-xs ds-mono text-muted-foreground">{r.detail}</div>
      <div className="flex items-center gap-3 text-[11px] ds-mono">
        {r.latencyMs !== undefined && <span>latência {r.latencyMs}ms</span>}
        <Button size="sm" variant="ghost" onClick={onRetry}
          disabled={r.status === 'unavailable' || r.status === 'probing'}
          className="ml-auto h-7 px-2 text-[11px]">
          Re-probe
        </Button>
      </div>
    </div>
  );
}

function Cap({ label, ok, pending }: { label: string; ok: boolean; pending?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className={cn(
        'w-2 h-2 rounded-full',
        pending ? 'bg-amber-400 animate-pulse' : ok ? 'bg-emerald-400' : 'bg-red-400/60',
      )} />
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto text-foreground">{pending ? 'PENDING' : ok ? 'AVAILABLE' : 'NO'}</span>
    </div>
  );
}
