/**
 * /dev/dmx-usb-mobile — Bench diagnostics for USB-C DMX transport on mobile.
 * Read-only: opens a link, sends ONE all-zero DMX frame, reports latency.
 * No channels active, no fixtures energised.
 */
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { getPlatformCapabilities } from '@/lib/platformCapabilities';
import {
  listAvailableTransports,
  openSerialLink,
  SerialBridgeError,
  type SerialTransportKind,
} from '@/lib/transport/serialBridge';
import {
  DMX_ADAPTERS,
  buildDMXFrame,
  buildENTTECProFrame,
  autoDetectDmxAdapter,
  type DmxAutoDetectResult,
} from '@/lib/wiredDmxEngine';

interface BenchEvent {
  ts: number;
  transport: SerialTransportKind | 'unknown';
  ok: boolean;
  latencyMs?: number;
  detail?: string;
}

export default function DevDmxUsbMobile() {
  const caps = useMemo(() => getPlatformCapabilities(), []);
  const [transports, setTransports] = useState<SerialTransportKind[]>([]);
  const [events, setEvents] = useState<BenchEvent[]>([]);
  const [running, setRunning] = useState(false);
  const [adapterId, setAdapterId] = useState(DMX_ADAPTERS[0].id);
  const [preferred, setPreferred] = useState<SerialTransportKind | ''>('');
  const [detected, setDetected] = useState<DmxAutoDetectResult | null>(null);
  const [detecting, setDetecting] = useState(false);

  useEffect(() => {
    setTransports(listAvailableTransports());
    // Silent scan on mount — no user prompt.
    autoDetectDmxAdapter().then(r => {
      if (r) { setDetected(r); setAdapterId(r.adapter.id); }
    }).catch(() => {});
  }, []);

  const runAutoDetect = async (promptIfMissing: boolean) => {
    setDetecting(true);
    try {
      const r = await autoDetectDmxAdapter({ promptIfMissing });
      setDetected(r);
      if (r) {
        setAdapterId(r.adapter.id);
        push({
          ts: Date.now(),
          transport: 'unknown',
          ok: true,
          detail: `auto-detect · ${r.label} (VID:${r.vendorId?.toString(16)} PID:${r.productId?.toString(16)}) → ${r.adapter.name}`,
        });
      } else {
        push({
          ts: Date.now(), transport: 'unknown', ok: false,
          detail: 'auto-detect · nenhum dispositivo USB-DMX conhecido encontrado',
        });
      }
    } finally {
      setDetecting(false);
    }
  };

  const push = (e: BenchEvent) =>
    setEvents(prev => [e, ...prev].slice(0, 50));

  const runBench = async () => {
    const adapter = DMX_ADAPTERS.find(a => a.id === adapterId) ?? DMX_ADAPTERS[0];
    setRunning(true);
    const started = performance.now();
    try {
      const link = await openSerialLink({
        baudRate: adapter.baudRate,
        dataBits: adapter.dataBits,
        stopBits: adapter.stopBits,
        parity: adapter.parity,
        preferred: preferred || undefined,
      });
      const channels = new Uint8Array(512);
      const frame = adapter.useWidgetProtocol
        ? buildENTTECProFrame(channels)
        : buildDMXFrame(channels);
      await link.write(frame);
      const latency = Math.round(performance.now() - started);
      push({
        ts: Date.now(),
        transport: link.info.transport,
        ok: true,
        latencyMs: latency,
        detail: `${adapter.name} · ${frame.length} B`,
      });
      await link.close();
    } catch (err) {
      const detail = err instanceof SerialBridgeError
        ? `${err.reason}: ${err.message}`
        : String((err as any)?.message ?? err);
      push({ ts: Date.now(), transport: 'unknown', ok: false, detail });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-background text-foreground p-4 space-y-4 max-w-3xl mx-auto">
      <header className="space-y-1">
        <h1 className="text-lg font-black tracking-tight">DMX USB-C · Mobile bench</h1>
        <p className="text-[11px] text-muted-foreground">
          Read-only. Abre a porta, envia UM frame all-zeros e fecha. Nenhuma fixture é energizada.
        </p>
      </header>

      <Card className="p-3 space-y-2">
        <div className="text-[10px] uppercase font-bold text-muted-foreground">Platform</div>
        <div className="flex flex-wrap gap-1.5 text-[11px]">
          <Badge variant="outline">platform: {caps.platform}</Badge>
          <Badge variant={caps.isNative ? 'default' : 'outline'}>native: {String(caps.isNative)}</Badge>
          <Badge variant={caps.hasWebSerial ? 'default' : 'outline'}>WebSerial: {String(caps.hasWebSerial)}</Badge>
          <Badge variant={caps.hasWebUsb ? 'default' : 'outline'}>WebUSB: {String(caps.hasWebUsb)}</Badge>
          <Badge variant={caps.hasCapacitorSerial ? 'default' : 'outline'}>CapUsbSerial: {String(caps.hasCapacitorSerial)}</Badge>
        </div>
      </Card>

      <Card className="p-3 space-y-2">
        <div className="text-[10px] uppercase font-bold text-muted-foreground">Transportes disponíveis</div>
        {transports.length === 0
          ? <p className="text-[11px] text-destructive">Nenhum transporte serial disponível.</p>
          : <div className="flex flex-wrap gap-1.5">{transports.map(t => <Badge key={t}>{t}</Badge>)}</div>}
      </Card>

      <Card className="p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[10px] uppercase font-bold text-muted-foreground">Auto-detect USB-DMX</div>
          {detected
            ? <Badge variant="default" className="text-[10px]">detectado</Badge>
            : <Badge variant="outline" className="text-[10px]">nenhum</Badge>}
        </div>
        {detected && (
          <div className="text-[11px] font-mono text-emerald-500">
            {detected.label} · VID:0x{detected.vendorId?.toString(16).padStart(4,'0')} · PID:0x{detected.productId?.toString(16).padStart(4,'0')}
            <div className="text-muted-foreground">→ {detected.adapter.name} · fonte: {detected.source}</div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" disabled={detecting} onClick={() => runAutoDetect(false)}>
            {detecting ? 'Escaneando…' : 'Escanear silencioso'}
          </Button>
          <Button variant="outline" size="sm" disabled={detecting} onClick={() => runAutoDetect(true)}>
            {detecting ? 'Aguardando…' : 'Auto-detect + picker'}
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground">
          Silencioso: reusa portas já autorizadas. Picker: abre diálogo filtrado a VID FTDI/DMXking.
        </p>
      </Card>

      <Card className="p-3 space-y-3">
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <label className="space-y-1">
            <span className="text-muted-foreground">Adapter</span>
            <select className="w-full h-8 bg-background border border-border rounded px-2"
              value={adapterId} onChange={e => setAdapterId(e.target.value)} disabled={running}>
              {DMX_ADAPTERS.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-muted-foreground">Preferred transport</span>
            <select className="w-full h-8 bg-background border border-border rounded px-2"
              value={preferred} onChange={e => setPreferred(e.target.value as any)} disabled={running}>
              <option value="">auto</option>
              {(['web-serial','capacitor-usb','webusb-ftdi'] as SerialTransportKind[]).map(t =>
                <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <Button className="w-full" disabled={running || transports.length === 0} onClick={runBench}>
          {running ? 'Executando…' : 'Abrir & enviar 1 frame all-zeros'}
        </Button>
      </Card>


      <Card className="p-3 space-y-1">
        <div className="text-[10px] uppercase font-bold text-muted-foreground">Eventos (50 mais recentes)</div>
        {events.length === 0
          ? <p className="text-[11px] text-muted-foreground">—</p>
          : (
            <ul className="text-[10px] font-mono space-y-0.5 max-h-72 overflow-auto">
              {events.map((e, i) => (
                <li key={i} className={e.ok ? 'text-emerald-500' : 'text-destructive'}>
                  {new Date(e.ts).toISOString().slice(11, 19)} · {e.transport}
                  {e.ok ? ` · ${e.latencyMs}ms` : ''} · {e.detail}
                </li>
              ))}
            </ul>
          )}
      </Card>
    </div>
  );
}
