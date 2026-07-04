/**
 * WaveflamerPairingWizard — mobile-first Plug & Play flow for Waveflamers.
 *
 * 3 steps:
 *   1. Scan hardware (multi-transport, honest)
 *   2. Cascade patch preview (auto Waveflamer 6CH profile, stepper for count)
 *   3. Streaming ready + optional low-power verify (reuses runFixtureTest)
 *
 * Never mutates workMode / SafetyStateMachine / CommandBus.
 * z-[9000] — E-STOP stays on top.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Cable, Radar, ChevronRight, Check, Play, Square, Flame, Shield, Wifi, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  scanFxkDmxHardware,
  pickBestScan,
  type ScanResult,
  type ScanTransport,
} from '@/lib/fxkDmxHardwareScanner';
import { HardwareScanRow } from './HardwareScanRow';
import {
  DMX_ADAPTERS,
  openDMXOutput,
  startDMXStream,
  stopDMXStream,
  closeDMXOutput,
  type DMXOutputStream,
} from '@/lib/wiredDmxEngine';
import {
  SHOWVEN_DMX_PROFILES,
  planShowvenCascade,
  writeSafeIdle,
  runFixtureTest,
  type FixtureTestHandle,
} from '@/lib/showvenDmxProfiles';
import { useSfxChannelStore } from '@/store/useSfxChannelStore';
import { saveWaveflamerPairing, loadWaveflamerPairing } from '@/lib/waveflamerPairingMemory';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStreamReady?: (stream: DMXOutputStream) => void;
}

const TRANSPORT_LABEL_PT: Record<ScanTransport, string> = {
  'web-serial': 'USB Serial',
  'capacitor-usb': 'USB Nativo (Android)',
  'webusb-ftdi': 'WebUSB FTDI (fallback)',
  'artnet': 'Art-Net Wi-Fi',
};

const WAVEFLAMER_PROFILE = SHOWVEN_DMX_PROFILES.find(p => p.id === 'waveflamer-6ch')!;

export default function WaveflamerPairingWizard({ open, onOpenChange, onStreamReady }: Props) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [scanning, setScanning] = useState(false);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [best, setBest] = useState<ScanResult | null>(null);
  const [count, setCount] = useState(6);
  const [startAddress, setStartAddress] = useState(1);
  const [universe, setUniverse] = useState(1);
  const [stream, setStream] = useState<DMXOutputStream | null>(null);
  const [streaming, setStreaming] = useState(false);
  const frameRef = useRef(new Uint8Array(512));

  // Restore last pairing silently (never auto-opens the port)
  useEffect(() => {
    if (!open) return;
    const snap = loadWaveflamerPairing();
    if (snap) {
      setCount(snap.count);
      setStartAddress(snap.startAddress);
      setUniverse(snap.universe);
    }
  }, [open]);

  const plan = useMemo(
    () => planShowvenCascade({
      profile: WAVEFLAMER_PROFILE, count, startAddress, universe,
    }),
    [count, startAddress, universe],
  );

  const runScan = useCallback(async () => {
    setScanning(true);
    setResults([]);
    setBest(null);
    try {
      const res = await scanFxkDmxHardware({
        onProgress: (partial) => {
          setResults(prev => {
            const next = prev.filter(r => r.transport !== partial.transport);
            next.push(partial);
            return next;
          });
        },
      });
      setResults(res);
      const b = pickBestScan(res);
      setBest(b);
      if (b) {
        toast.success(`✓ ${b.device?.displayLabel ?? b.label} detectado`);
        setStep(2);
      } else {
        toast.info('Nenhum hardware DMX encontrado. Verifique o cabo e permissões.');
      }
    } finally {
      setScanning(false);
    }
  }, []);

  const [wifiScanning, setWifiScanning] = useState(false);
  const runWifiScan = useCallback(async () => {
    setWifiScanning(true);
    try {
      const res = await scanFxkDmxHardware({
        artnetTimeoutMs: 2500,
        skip: { 'web-serial': true, 'capacitor-usb': true, 'webusb-ftdi': true },
        onProgress: (partial) => {
          if (partial.transport !== 'artnet') return;
          setResults(prev => {
            const next = prev.filter(r => r.transport !== 'artnet');
            next.push(partial);
            return next;
          });
        },
      });
      const artnet = res.find(r => r.transport === 'artnet');
      if (artnet?.status === 'found') {
        const n = artnet.nodes?.length ?? 1;
        toast.success(`Wi-Fi · ${n} nó${n > 1 ? 's' : ''} Art-Net encontrado${n > 1 ? 's' : ''}`);
        setBest(prev => prev ?? artnet);
      } else if (artnet?.status === 'unavailable') {
        toast.info(artnet.hint ?? 'Wi-Fi Art-Net indisponível neste dispositivo.');
      } else if (artnet?.status === 'none') {
        toast.info(artnet.hint ?? 'Nenhum nó Art-Net respondeu no Wi-Fi.');
      } else {
        toast.error(artnet?.error ?? 'Falha no scan Wi-Fi.');
      }
    } finally {
      setWifiScanning(false);
    }
  }, []);

  const handlePatchAndStream = useCallback(async () => {
    if (plan.overflow) {
      toast.error(`Cascade excede 512 (termina em ${plan.units.at(-1)?.endAddress}).`);
      return;
    }
    const adapterId = best?.device?.adapterId ?? 'generic';
    const adapter = DMX_ADAPTERS.find(a => a.id === adapterId) ?? DMX_ADAPTERS[4];

    try {
      const s = await openDMXOutput(adapter);
      s.universe = universe;
      s.fps = 44;

      // Patch + safe-idle
      const store = useSfxChannelStore.getState();
      for (const u of plan.units) store.addChannel(u.channel);
      for (const u of plan.units) writeSafeIdle(frameRef.current, WAVEFLAMER_PROFILE, u.startAddress);

      startDMXStream(s, () => frameRef.current, 44);
      setStream(s);
      setStreaming(true);
      setStep(3);
      onStreamReady?.(s);

      saveWaveflamerPairing({
        adapterId: adapter.id,
        transport: (best?.transport as any) ?? null,
        vendorId: best?.device?.vendorId,
        productId: best?.device?.productId,
        universe,
        profileId: WAVEFLAMER_PROFILE.id,
        count,
        startAddress,
      });

      toast.success(`${plan.units.length}× Waveflamer · CH ${startAddress}–${plan.units.at(-1)?.endAddress} · streaming 44fps`);
    } catch (err: any) {
      toast.error(`Falha ao abrir porta: ${err?.message ?? 'desconhecido'}`);
    }
  }, [plan, best, universe, count, startAddress, onStreamReady]);

  // Fixture verify (per full cascade, capped 25%)
  const testHandleRef = useRef<FixtureTestHandle | null>(null);
  const [testActive, setTestActive] = useState(false);
  const [testPhase, setTestPhase] = useState<string | null>(null);
  useEffect(() => () => { testHandleRef.current?.cancel(); }, []);

  // Force refresh of framesSent counter in step 3 (stream mutates in place)
  const [, forceRender] = useState(0);
  useEffect(() => {
    if (step !== 3 || !stream) return;
    const id = setInterval(() => forceRender(n => n + 1), 500);
    return () => clearInterval(id);
  }, [step, stream]);

  const handleVerify = useCallback(() => {
    if (testHandleRef.current) {
      testHandleRef.current.cancel();
      testHandleRef.current = null;
      setTestActive(false);
      setTestPhase(null);
      return;
    }
    toast.warning('🔥 Pulso de verificação · ≤25% · confirme bocais livres', { duration: 4000 });
    const h = runFixtureTest({
      profile: WAVEFLAMER_PROFILE,
      startAddresses: plan.units.map(u => u.startAddress),
      frame: frameRef.current,
      maxIntensity: 64,
      pulseCount: 2,
      onStep: (info) => setTestPhase(`${info.phase} · ${info.value}`),
    });
    testHandleRef.current = h;
    setTestActive(true);
    h.promise.finally(() => {
      testHandleRef.current = null;
      setTestActive(false);
      setTimeout(() => setTestPhase(null), 400);
    });
  }, [plan]);

  const handleClose = useCallback(async () => {
    testHandleRef.current?.cancel();
    if (stream) {
      stopDMXStream(stream);
      await closeDMXOutput(stream);
      setStream(null);
      setStreaming(false);
    }
    setStep(1);
    setResults([]);
    setBest(null);
    onOpenChange(false);
  }, [stream, onOpenChange]);

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) handleClose(); else onOpenChange(o); }}>
      <SheetContent
        side="bottom"
        className="h-[92dvh] max-h-[92dvh] p-0 z-[9000] flex flex-col"
      >
        <SheetHeader className="px-4 pt-4 pb-3 border-b border-border/40 shrink-0">
          <SheetTitle className="flex items-center gap-2 text-sm">
            <Flame className="w-4 h-4 text-orange-400" />
            Waveflamer · Conectar
            <Badge variant="outline" className="ml-auto text-[9px]">Passo {step} de 3</Badge>
          </SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {step === 1 && (
            <div className="space-y-4">
              <div className="flex flex-col items-center text-center gap-2 py-6">
                <div className="w-14 h-14 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center">
                  <Cable className="w-7 h-7 text-cyan-400" />
                </div>
                <p className="text-sm font-semibold">Pluga o USB-DMX ou conecta no Wi-Fi</p>
                <p className="text-[11px] text-muted-foreground max-w-xs">
                  O scanner varre USB Serial, USB Nativo (Android), WebUSB FTDI e Art-Net em paralelo — sem inventar dispositivos.
                </p>
              </div>
              <Button
                onClick={runScan}
                disabled={scanning}
                className="w-full min-h-[56px] text-sm font-bold"
              >
                <Radar className={cn('w-5 h-5 mr-2', scanning && 'animate-spin')} />
                {scanning ? 'Escaneando…' : 'Escanear Hardware'}
              </Button>
              {results.length > 0 && (
                <div className="space-y-2">
                  {(['web-serial', 'capacitor-usb', 'webusb-ftdi', 'artnet'] as ScanTransport[]).map(t => (
                    <HardwareScanRow
                      key={t}
                      result={results.find(r => r.transport === t)}
                      scanning={scanning && !results.find(r => r.transport === t)}
                      transportLabel={TRANSPORT_LABEL_PT[t]}
                    />
                  ))}
                </div>
              )}

              {/* Wi-Fi Art-Net dedicated scan (browser can't UDP; needs bridge/edge-fn/native) */}
              {(() => {
                const wifi = results.find(r => r.transport === 'artnet');
                const nodes = wifi?.nodes ?? [];
                const iconCls = wifi?.status === 'found' ? 'text-emerald-400' :
                                wifi?.status === 'unavailable' ? 'text-muted-foreground/60' :
                                wifi?.status === 'none' ? 'text-amber-400' :
                                'text-cyan-400';
                const Icon = wifi?.status === 'unavailable' ? WifiOff : Wifi;
                return (
                  <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/[0.03] p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      <Icon className={cn('w-4 h-4', iconCls, wifiScanning && 'animate-pulse')} />
                      <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">Wi-Fi · Art-Net</span>
                      <Badge variant="outline" className="ml-auto text-[9px]">
                        {wifi?.status === 'found' ? `${nodes.length} nó${nodes.length > 1 ? 's' : ''}` :
                         wifi?.status === 'none' ? 'sem resposta' :
                         wifi?.status === 'unavailable' ? 'indisponível' :
                         wifi?.status === 'error' ? 'erro' :
                         wifiScanning ? 'escaneando…' : 'pronto'}
                      </Badge>
                    </div>
                    <Button
                      variant="outline"
                      onClick={runWifiScan}
                      disabled={wifiScanning || scanning}
                      className="w-full min-h-[44px] text-[12px] font-semibold border-cyan-500/30 hover:bg-cyan-500/10"
                    >
                      <Radar className={cn('w-4 h-4 mr-2', wifiScanning && 'animate-spin')} />
                      {wifiScanning ? 'Varrendo rede…' : 'Escanear Wi-Fi (Art-Net)'}
                    </Button>
                    {nodes.length > 0 && (
                      <ul className="space-y-1 pt-1">
                        {nodes.slice(0, 6).map(n => (
                          <li key={n.ip} className="flex items-center gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/5 px-2 py-1.5">
                            <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-[11px] font-semibold text-emerald-100 truncate">
                                {n.shortName || 'Art-Net Node'}
                              </p>
                              <p className="text-[10px] text-muted-foreground font-mono truncate">
                                {n.ip} · {n.universes.length ? `U${n.universes.join(',')}` : 'sem universo'} · {n.source}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                    {wifi?.hint && wifi.status !== 'found' && (
                      <p className="text-[10px] text-muted-foreground leading-relaxed pt-1">
                        <span className="font-bold text-amber-300">Dica: </span>{wifi.hint}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {best && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
                  <p className="text-[10px] text-emerald-300 uppercase font-bold">Detectado</p>
                  <p className="text-sm font-semibold text-emerald-100 truncate">
                    {best.device?.displayLabel ?? best.label}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    via {TRANSPORT_LABEL_PT[best.transport]} · {best.device?.adapterName}
                  </p>
                </div>
              )}

              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-[10px] uppercase text-muted-foreground font-bold">Universo</span>
                  <select
                    className="w-full min-h-[48px] bg-background border border-border rounded-lg px-3 text-sm"
                    value={universe}
                    onChange={e => setUniverse(Number(e.target.value))}
                  >
                    {Array.from({ length: 8 }, (_, i) => (
                      <option key={i + 1} value={i + 1}>Universe {i + 1}</option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] uppercase text-muted-foreground font-bold">Unidades</span>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" className="min-h-[48px] w-12 text-lg"
                              onClick={() => setCount(c => Math.max(1, c - 1))}>−</Button>
                      <input
                        type="number" min={1} max={64}
                        value={count}
                        onChange={e => setCount(Math.max(1, Math.min(64, Number(e.target.value) || 1)))}
                        className="flex-1 min-h-[48px] bg-background border border-border rounded-lg px-3 text-sm text-center tabular-nums"
                      />
                      <Button variant="outline" size="sm" className="min-h-[48px] w-12 text-lg"
                              onClick={() => setCount(c => Math.min(64, c + 1))}>+</Button>
                    </div>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] uppercase text-muted-foreground font-bold">Start CH</span>
                    <input
                      type="number" min={1} max={512}
                      value={startAddress}
                      onChange={e => setStartAddress(Math.max(1, Math.min(512, Number(e.target.value) || 1)))}
                      className="w-full min-h-[48px] bg-background border border-border rounded-lg px-3 text-sm text-center tabular-nums"
                    />
                  </label>
                </div>
              </div>

              <div className="rounded-lg bg-muted/10 border border-border/40 p-2 max-h-32 overflow-y-auto text-[10px] font-mono">
                {plan.units.slice(0, 6).map(u => (
                  <div key={u.index} className="flex justify-between">
                    <span>#{u.index}</span>
                    <span>CH {u.startAddress}–{u.endAddress}</span>
                  </div>
                ))}
                {plan.units.length > 6 && (
                  <div className="text-muted-foreground/60">… +{plan.units.length - 6} unidades</div>
                )}
              </div>

              {plan.overflow && (
                <p className="text-[10px] text-destructive">Excede 512 slots — reduza a quantidade.</p>
              )}

              <Button
                onClick={handlePatchAndStream}
                disabled={plan.overflow}
                className="w-full min-h-[56px] text-sm font-bold"
              >
                <ChevronRight className="w-5 h-5 mr-2" />
                Patchear + iniciar streaming + safe-idle
              </Button>
            </div>
          )}

          {step === 3 && stream && (
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 flex items-center gap-3">
                <Check className="w-6 h-6 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-emerald-100 truncate">Streaming ativo</p>
                  <p className="text-[10px] text-muted-foreground">
                    Universe {stream.universe} · {stream.fps}fps · {stream.framesSent} frames
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-border/40 bg-muted/5 p-3 space-y-2">
                <p className="text-[10px] uppercase text-muted-foreground font-bold">Verificação</p>
                <p className="text-[10px] text-muted-foreground/80 leading-tight">
                  2 pulsos curtos + rampa capada a 25%. Confirme visualmente que não há material combustível no bocal.
                </p>
                <Button
                  variant={testActive ? 'destructive' : 'outline'}
                  onClick={handleVerify}
                  className="w-full min-h-[52px] text-sm"
                >
                  {testActive
                    ? <><Square className="w-4 h-4 mr-2" /> Cancelar verificação</>
                    : <><Play className="w-4 h-4 mr-2" /> Pulso de verificação (≤25%)</>}
                </Button>
                {testPhase && (
                  <div className="text-[10px] font-mono text-amber-300 text-center py-1">{testPhase}</div>
                )}
              </div>

              <div className="rounded-lg border border-border/40 bg-muted/5 p-3 flex items-start gap-2">
                <Shield className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                <p className="text-[10px] text-muted-foreground leading-tight">
                  Este assistente é uma ferramenta de bench. Firing real permanece gateado pelo Safety State Machine + Phase 2.
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-border/40 px-4 py-3 shrink-0 flex gap-2">
          <Button variant="outline" onClick={handleClose} className="flex-1 min-h-[48px] text-sm">
            {step === 3 ? 'Concluir' : 'Cancelar'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
