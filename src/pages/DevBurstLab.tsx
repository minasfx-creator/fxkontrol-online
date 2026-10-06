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
import ShellBurstRenderer from '@/components/editor/effects/ShellBurstRenderer';
import type { BurstPattern } from '@/lib/pyroPhysics';
import { Button } from '@/components/ui/button';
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

function Viewport({ presetId, side, pattern, caliber, progress, seed, paused, replay }: {
  presetId: BurstLabPresetId; side: 'A' | 'B'; pattern: BurstPattern; caliber: number;
  progress: number; seed: number; paused: boolean; replay: number;
}) {
  const preset = BURST_LAB_PRESETS[presetId];
  const c = preset.calibration;
  return (
    <section className="relative min-h-[240px] flex-1 rounded-md border border-border overflow-hidden" aria-label={`Lado ${side}: ${preset.label}`}>
      <Canvas camera={{ position: [0, 55, 110], fov: 50 }} gl={{ antialias: true }}>
        <color attach="background" args={['#050810']} />
        <ambientLight intensity={0.08} />
        <gridHelper args={[300, 30, '#0e2a33', '#0a1a20']} />
        <ShellBurstRenderer
          key={`${side}-${pattern}-${caliber}-${replay}`}
          position={[0, 60, 0]} color={COLOR} progress={Math.max(0.001, progress)}
          caliber={caliber} pattern={pattern} trailType="glitter"
          visualCalibration={c} deterministicSeed={seed} simulationPaused={paused}
        />
        <OrbitControls target={[0, 55, 0]} />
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
  const [settings, setSettings] = useState(() => loadBurstLabSettings(storage));
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replay, setReplay] = useState(0);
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
      setProgress((p) => {
        const n = p + dt / PERIOD_S;
        const target = seekTarget.current;
        if (target != null && n >= target) {
          seekTarget.current = null;
          setPaused(true);
          return target;
        }
        if (n >= 1) { setReplay((r) => r + 1); return 0; }
        return n;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused]);

  const seed = createBurstLabSeed(settings.pattern, settings.caliber, 0);
  const update = (patch: Partial<typeof settings>) => {
    setSettings((s) => ({ ...s, ...patch }));
    setProgress(0); setReplay((r) => r + 1);
  };
  const jumpTo = (m: number) => {
    // Re-simula do zero até o marco (mesma semente) e congela ali.
    seekTarget.current = clampBurstLabProgress(m);
    setProgress(0); setReplay((r) => r + 1); setPaused(false);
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
          <span className="text-muted-foreground uppercase">Padrão</span>
          <select aria-label="Padrão" className="bg-card border border-border rounded px-2 py-1"
            value={settings.pattern} onChange={(e) => update({ pattern: e.target.value as BurstPattern })}>
            {PATTERNS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-ds-caption">
          <span className="text-muted-foreground uppercase">Calibre</span>
          <select aria-label="Calibre" className="bg-card border border-border rounded px-2 py-1"
            value={settings.caliber} onChange={(e) => update({ caliber: Number(e.target.value) })}>
            {BURST_LAB_CALIBERS.map((c) => <option key={c} value={c}>{c}"</option>)}
          </select>
        </label>
        {presetSelect('leftPreset', 'A')}
        {presetSelect('rightPreset', 'B')}
        <Button size="sm" variant="outline" onClick={() => update(swapBurstLabPresets(settings))}>Trocar A↔B</Button>
      </header>

      <div className="p-3 border-b border-border flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => setPaused((p) => !p)}>{paused ? 'Reproduzir' : 'Pausar'}</Button>
        <Button size="sm" variant="outline" onClick={() => { setProgress(0); setReplay((r) => r + 1); setPaused(false); }}>Re-disparar</Button>
        <span className="text-ds-caption text-muted-foreground">Capturas:</span>
        {BURST_LAB_MARKERS.map((m) => (
          <Button key={m} size="sm" variant={paused && Math.abs(progress - m) < 1e-6 ? 'default' : 'outline'} onClick={() => jumpTo(m)}>
            {Math.round(m * 100)}%
          </Button>
        ))}
        <span className="ds-mono text-ds-caption ml-auto" aria-live="polite">
          progresso {(progress * 100).toFixed(1)}% · semente {seed}
        </span>
      </div>

      <div className="flex-1 min-h-0 p-3 flex flex-col md:flex-row gap-3">
        <Viewport side="A" presetId={settings.leftPreset} pattern={settings.pattern} caliber={settings.caliber}
          progress={progress} seed={seed} paused={paused} replay={replay} />
        <Viewport side="B" presetId={settings.rightPreset} pattern={settings.pattern} caliber={settings.caliber}
          progress={progress} seed={seed} paused={paused} replay={replay} />
      </div>
    </main>
  );
}
