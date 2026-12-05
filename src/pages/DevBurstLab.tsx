/**
 * /dev/burst-lab — Laboratório A/B calibrado.
 *
 * Mesmo padrão, calibre, cor, semente e progresso canônico nos dois lados;
 * só muda o preset visual (Finale Reference × Field Realistic). A calibração
 * é passada como prop instance-local ao renderer — nada operacional é mutado.
 */
import { useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import CometEffect from '@/components/editor/effects/CometEffect';
import { COMET_APPEARANCES, type CometAppearance } from '@/lib/cometVisualState';
import { Download, Play, Pause, RotateCcw, ArrowLeftRight } from 'lucide-react';
import ShellBurstRenderer from '@/components/editor/effects/ShellBurstRenderer';
import type { BurstPattern } from '@/lib/pyroPhysics';
import { Button } from '@/components/ui/button';
import PostProcessing from '@/components/editor/PostProcessing';
import NightSkyDome from '@/components/editor/skycanvas/NightSkyDome';
import { getRenderQuality } from '@/render/finish/renderQuality';
import {
  BURST_LAB_CALIBERS, BURST_LAB_MARKERS, BURST_LAB_PRESETS, type BurstLabPresetId,
  clampBurstLabProgress, createBurstLabSeed, loadBurstLabSettings, saveBurstLabSettings,
  swapBurstLabPresets,
} from '@/lib/burstLabCalibration';

const PATTERNS: BurstPattern[] = [
  'peony', 'chrysanthemum', 'dahlia', 'ring', 'crossette',
  'willow', 'kamuro', 'brocade', 'palm', 'horsetail',
];
const PERIOD_S = 5;
const COLOR = '#ff8a3d';
const storage = typeof window !== 'undefined' ? window.localStorage : undefined;

function Viewport({ presetId, side, pattern, caliber, progress, seed, paused, replay, effect, appearance, finish }: {
  finish: boolean;
  effect: 'shell' | 'comet'; appearance: CometAppearance;
  presetId: BurstLabPresetId; side: 'A' | 'B'; pattern: BurstPattern; caliber: number;
  progress: number; seed: number; paused: boolean; replay: number;
}) {
  const preset = BURST_LAB_PRESETS[presetId];
  const c = preset.calibration;
  const quality = getRenderQuality();
  return (
    <section data-side={side} data-progress={progress.toFixed(6)} className="relative h-[360px] min-h-[300px] md:h-[480px] flex-1 rounded-md border border-border overflow-hidden" aria-label={`Lado ${side}: ${preset.label}`}>
      <Canvas camera={{ position: effect === 'comet' ? [0, 40, 120] : [0, 55, 110], fov: 50 }} gl={{ antialias: quality.antialias, preserveDrawingBuffer: true }} dpr={quality.dpr}>
        <color attach="background" args={['#050810']} />
        <ambientLight intensity={0.08} />
        <gridHelper args={[300, 30, '#0e2a33', '#0a1a20']} />
        {effect === 'comet' ? <CometEffect
          key={`${side}-comet-${caliber}-${appearance}-${replay}`}
          position={[0, 0, 0]} color={COLOR} progress={progress} mode="rising"
          caliber={caliber} launchPitch={85} appearance={appearance}
          simulationTime={progress * PERIOD_S} simulationDuration={PERIOD_S}
          deterministicSeed={seed} visualCalibration={c}
        /> : <ShellBurstRenderer
          key={`${side}-${pattern}-${caliber}-${replay}`}
          position={[0, 60, 0]} color={COLOR} progress={Math.max(0.001, progress)}
          caliber={caliber} pattern={pattern} trailType="glitter"
          visualCalibration={c} deterministicSeed={seed} simulationPaused={paused} simulationTime={progress * PERIOD_S}
        />}
        <OrbitControls target={effect === 'comet' ? [0, 45, 0] : [0, 55, 0]} />
        {finish && <NightSkyDome />}
        {finish && quality.postFx !== 'none' && <PostProcessing activeBurstCount={progress > 0 && progress < 0.95 ? 1 : 0} quality={quality.postFx} />}
      </Canvas>
      <div className="absolute top-2 left-2 rounded bg-card/80 px-2 py-1 text-ds-caption ds-mono pointer-events-none">
        <div className="text-foreground font-semibold">{side} · {preset.label}</div>
        <div className="text-muted-foreground">
          HDR ×{c.hdrMultiplier} · flash ×{c.flashMultiplier} · fumaça ×{c.smokeOpacityMultiplier}
        </div>
        <div className="text-muted-foreground">
          arrasto ×{c.dragMultiplier} · brasa ×{c.afterglowMultiplier} · vida ×{c.lifetimeMultiplier}
        </div>
      </div>
    </section>
  );
}

export default function DevBurstLab() {
  const [captureError, setCaptureError] = useState('');
  const [settings, setSettings] = useState(() => loadBurstLabSettings(storage));
  const [progress, setProgress] = useState(0);
  const clockProgress = useRef(0);
  const [paused, setPaused] = useState(false);
  const [replay, setReplay] = useState(0);
  const [finish, setFinish] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('finish') === '1');
  const last = useRef<number | null>(null);
  const seekTarget = useRef<number | null>(null);

  useEffect(() => { document.title = 'Burst Lab A/B — Finale × Campo | FXKONTROL'; }, []);
  useEffect(() => { saveBurstLabSettings(settings, storage); }, [settings]);

  // Relógio canônico único: os dois lados leem exatamente o mesmo progresso.
  useEffect(() => {
    if (paused) { last.current = null; return; }
    let raf = 0;
    const tick = (now: number) => {
      const dt = last.current == null ? 0 : Math.min(0.05, (now - last.current) / 1000);
      last.current = now;
      const n = clockProgress.current + dt / PERIOD_S;
      const target = seekTarget.current;
      if (target != null && n >= target) {
        seekTarget.current = null;
        clockProgress.current = target;
        setProgress(target);
        setPaused(true);
        last.current = null;
        return;
      }
      if (n >= 1) {
        clockProgress.current = 0;
        setReplay((r) => r + 1);
      } else clockProgress.current = n;
      setProgress(clockProgress.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused]);

  const seed = createBurstLabSeed(settings.effect === 'comet' ? `comet-${settings.cometAppearance ?? 'glitter'}` : settings.pattern, settings.caliber, 0);
  const update = (patch: Partial<typeof settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    seekTarget.current = null; last.current = null; clockProgress.current = 0;
    setProgress(0); setReplay((r) => r + 1);
  };
  const jumpTo = (m: number) => {
    // Re-simula do zero até o marco (mesma semente) e congela ali.
    seekTarget.current = clampBurstLabProgress(m);
    last.current = null; clockProgress.current = 0;
    setProgress(0); setReplay((r) => r + 1); setPaused(false);
  };

  const capture = () => {
    setPaused(true);
    setCaptureError('');
    // Give both canvases two frames to render the same frozen state.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      try {
        const canvases = Array.from(document.querySelectorAll<HTMLCanvasElement>('[data-side] canvas'));
        if (canvases.length !== 2) throw new Error('Captura indisponível');
        const output = document.createElement('canvas');
        output.width = canvases[0].width * 2;
        output.height = canvases[0].height + 56;
        const context = output.getContext('2d');
        if (!context) throw new Error('Captura indisponível');
        context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--background').trim() ? 'hsl(' + getComputedStyle(document.documentElement).getPropertyValue('--background') + ')' : 'black';
        context.fillRect(0, 0, output.width, output.height);
        context.fillStyle = 'white'; context.font = '18px monospace';
        canvases.forEach((canvas, i) => {
          context.drawImage(canvas, i * canvases[0].width, 56, canvases[0].width, canvases[0].height);
          const preset = i === 0 ? settings.leftPreset : settings.rightPreset;
          context.fillText(`${i === 0 ? 'A' : 'B'} · ${BURST_LAB_PRESETS[preset].label} · ${settings.caliber}" · ${(progress * 100).toFixed(0)}%`, i * canvases[0].width + 12, 32);
        });
        const link = document.createElement('a');
        link.download = `fxk-ab-${settings.effect ?? 'shell'}-${Math.round(progress * 100)}.png`;
        link.href = output.toDataURL('image/png'); link.click();
      } catch { setCaptureError('Não foi possível salvar a captura.'); }
    }));
  };

  const presetSelect = (side: 'leftPreset' | 'rightPreset', label: string) => (
    <label className="flex items-center gap-2 text-ds-caption">
      <span className="text-muted-foreground uppercase">{label}</span>
      <select aria-label={`Preset ${label}`} className="bg-card border border-border rounded px-2 py-1"
        value={settings[side]} onChange={(e) => update({ [side]: e.target.value as BurstLabPresetId })}>
        {Object.values(BURST_LAB_PRESETS).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
    </label>
  );

  return (
    <main className="min-h-dvh w-full bg-background text-foreground flex flex-col">
      <header className="p-3 border-b border-border flex flex-wrap items-center gap-3">
        <h1 className="text-ds-h4">Burst Lab A/B — Finale × Campo</h1>
        <label className="flex items-center gap-2 text-ds-caption">
          <span className="text-muted-foreground uppercase">Efeito</span>
          <select aria-label="Efeito" className="bg-card border border-border rounded px-2 py-1"
            value={settings.effect ?? 'shell'} onChange={(e) => update({ effect: e.target.value as 'shell' | 'comet' })}>
            <option value="shell">Bomba aérea</option><option value="comet">Cometa</option>
          </select>
        </label>
        {settings.effect === 'comet' ? <label className="flex items-center gap-2 text-ds-caption">
          <span className="text-muted-foreground uppercase">Composição</span>
          <select aria-label="Composição" className="bg-card border border-border rounded px-2 py-1"
            value={settings.cometAppearance ?? 'glitter'} onChange={(e) => update({ cometAppearance: e.target.value as CometAppearance })}>
            {COMET_APPEARANCES.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label> : <label className="flex items-center gap-2 text-ds-caption">
          <span className="text-muted-foreground uppercase">Padrão</span>
          <select aria-label="Padrão" className="bg-card border border-border rounded px-2 py-1"
            value={settings.pattern} onChange={(e) => update({ pattern: e.target.value as BurstPattern })}>
            {PATTERNS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>}
        <label className="flex items-center gap-2 text-ds-caption">
          <span className="text-muted-foreground uppercase">Calibre</span>
          <select aria-label="Calibre" className="bg-card border border-border rounded px-2 py-1"
            value={settings.caliber} onChange={(e) => update({ caliber: Number(e.target.value) })}>
            {BURST_LAB_CALIBERS.map((c) => <option key={c} value={c}>{c}"</option>)}
          </select>
        </label>
        {presetSelect('leftPreset', 'A')}
        {presetSelect('rightPreset', 'B')}
        <Button size="sm" variant="outline" onClick={() => update(swapBurstLabPresets(settings))}><ArrowLeftRight className="h-4 w-4" />Trocar A↔B</Button>
      </header>

      <div className="p-3 border-b border-border flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setPaused((p) => !p)}>{paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}{paused ? 'Reproduzir' : 'Pausar'}</Button>
        <Button size="sm" variant="outline" onClick={() => { seekTarget.current = null; last.current = null; clockProgress.current = 0; setProgress(0); setReplay((r) => r + 1); setPaused(false); }}><RotateCcw className="h-4 w-4" />Re-disparar</Button>
        <span className="text-ds-caption text-muted-foreground">Capturas:</span>
        {BURST_LAB_MARKERS.map((m) => (
          <Button key={m} size="sm" variant={paused && Math.abs(progress - m) < 1e-6 ? 'default' : 'outline'} onClick={() => jumpTo(m)}>
            {Math.round(m * 100)}%
          </Button>
        ))}
        <Button size="sm" variant="outline" onClick={capture}><Download className="h-4 w-4" />Salvar A/B</Button>
        <Button size="sm" variant={finish ? 'default' : 'outline'} aria-pressed={finish} onClick={() => setFinish((f) => !f)}>Acabamento (brilho + céu): {finish ? 'ligado' : 'desligado'}</Button>
        <span className="ds-mono text-ds-caption ml-auto" aria-live="polite">
          progresso {(progress * 100).toFixed(1)}% · semente {seed}
        </span>
      </div>

      {captureError && <p role="alert" className="px-3 text-destructive text-ds-caption">{captureError}</p>}
      <div className="flex-1 min-h-0 p-3 flex flex-col md:flex-row gap-3">
        <Viewport side="A" presetId={settings.leftPreset} pattern={settings.pattern} caliber={settings.caliber}
          effect={settings.effect ?? 'shell'} appearance={settings.cometAppearance ?? 'glitter'} progress={progress} seed={seed} paused={paused} replay={replay} finish={finish} />
        <Viewport side="B" presetId={settings.rightPreset} pattern={settings.pattern} caliber={settings.caliber}
          effect={settings.effect ?? 'shell'} appearance={settings.cometAppearance ?? 'glitter'} progress={progress} seed={seed} paused={paused} replay={replay} finish={finish} />
      </div>
    </main>
  );
}
