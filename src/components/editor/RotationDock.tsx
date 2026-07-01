/**
 * RotationDock — Draggable floating panel for formation rotation & typography.
 * Feeds useFormationTransformStore. Renderers (SwarmGPT, text formations) subscribe.
 * Zero side-effects on Safety/CommandBus.
 */
import { memo, useCallback } from 'react';
import DraggableFloatingPanel from './DraggableFloatingPanel';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { RotateCw, RotateCcw, FlipHorizontal2, FlipVertical2, Compass, Type as TypeIcon, MoveVertical } from 'lucide-react';
import { cn } from '@/lib/utils';
import { haptics } from '@/lib/haptics';
import {
  useFormationTransformStore,
  FORMATION_PRESETS,
  type BaselineAlign,
} from '@/store/useFormationTransformStore';

const BASELINES: { id: BaselineAlign; label: string }[] = [
  { id: 'center', label: 'Centro' },
  { id: 'baseline', label: 'Base' },
  { id: 'bottom', label: 'Inferior' },
  { id: 'top', label: 'Superior' },
];

function CompassDial({ heading }: { heading: number }) {
  return (
    <div className="relative w-14 h-14 rounded-full border border-border/40 bg-background/60 shadow-inner">
      <div
        className="absolute inset-1 rounded-full transition-transform duration-150"
        style={{ transform: `rotate(${-heading}deg)` }}
      >
        <div className="absolute left-1/2 top-0 -translate-x-1/2 w-0.5 h-3 bg-primary rounded-full shadow-[0_0_6px_hsl(var(--primary)/0.7)]" />
        <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-0.5 h-2 bg-muted-foreground/60 rounded-full" />
      </div>
      <div className="absolute inset-0 flex items-center justify-center text-[9px] font-mono text-muted-foreground">
        {Math.round(heading)}°
      </div>
    </div>
  );
}

function RotationDockBody() {
  const s = useFormationTransformStore();

  const nudge = useCallback((k: 'heading' | 'pitch' | 'roll', delta: number) => {
    haptics.light();
    const cur = s[k];
    if (k === 'heading') s.setHeading((cur + delta + 360) % 360);
    else if (k === 'pitch') s.setPitch(Math.max(-90, Math.min(90, cur + delta)));
    else s.setRoll(Math.max(-180, Math.min(180, cur + delta)));
  }, [s]);

  return (
    <div className="w-[280px] p-3 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
          <Compass className="w-3 h-3 text-primary" />
          Rotação · Formação
        </div>
        <CompassDial heading={s.heading} />
      </div>

      {/* Presets */}
      <div className="grid grid-cols-3 gap-1">
        {FORMATION_PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => { haptics.light(); s.applyPreset(p.id); }}
            title={p.hint}
            className="px-1.5 py-1.5 rounded-md text-[9px] font-mono uppercase tracking-wider bg-muted/20 hover:bg-primary/20 hover:text-primary border border-border/25 transition-colors"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* HPR sliders */}
      {[
        { k: 'heading' as const, label: 'H', min: 0, max: 360, val: s.heading, set: s.setHeading },
        { k: 'pitch'   as const, label: 'P', min: -90, max: 90,  val: s.pitch,   set: s.setPitch },
        { k: 'roll'    as const, label: 'R', min: -180, max: 180, val: s.roll,   set: s.setRoll },
      ].map(({ k, label, min, max, val, set }) => (
        <div key={k} className="space-y-1">
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className="text-muted-foreground">{label}</span>
            <div className="flex items-center gap-1">
              <button onClick={() => nudge(k, -5)} className="w-5 h-5 rounded bg-muted/20 hover:bg-primary/20 text-muted-foreground hover:text-primary transition-colors">
                <RotateCcw className="w-3 h-3 mx-auto" />
              </button>
              <span className="w-10 text-right text-foreground tabular-nums">{Math.round(val)}°</span>
              <button onClick={() => nudge(k, +5)} className="w-5 h-5 rounded bg-muted/20 hover:bg-primary/20 text-muted-foreground hover:text-primary transition-colors">
                <RotateCw className="w-3 h-3 mx-auto" />
              </button>
            </div>
          </div>
          <Slider min={min} max={max} step={1} value={[val]} onValueChange={([v]) => set(v)} />
        </div>
      ))}

      {/* Mirror */}
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => { haptics.light(); s.toggleMirrorH(); }}
          className={cn(
            'flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-[10px] font-mono uppercase tracking-wider border transition-colors',
            s.mirrorH ? 'bg-primary/20 text-primary border-primary/40' : 'bg-muted/15 border-border/25 text-muted-foreground hover:text-foreground'
          )}
        >
          <FlipHorizontal2 className="w-3 h-3" /> H
        </button>
        <button
          onClick={() => { haptics.light(); s.toggleMirrorV(); }}
          className={cn(
            'flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-[10px] font-mono uppercase tracking-wider border transition-colors',
            s.mirrorV ? 'bg-primary/20 text-primary border-primary/40' : 'bg-muted/15 border-border/25 text-muted-foreground hover:text-foreground'
          )}
        >
          <FlipVertical2 className="w-3 h-3" /> V
        </button>
      </div>

      <div className="h-px bg-border/30" />

      {/* Typography */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
          <TypeIcon className="w-3 h-3 text-primary" /> Tipografia
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-mono">
            <span className="text-muted-foreground">Kerning</span>
            <span className="tabular-nums">{s.kerning.toFixed(2)}×</span>
          </div>
          <Slider min={0.6} max={1.8} step={0.02} value={[s.kerning]} onValueChange={([v]) => s.setKerning(v)} />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-mono">
            <span className="text-muted-foreground">Letter spacing</span>
            <span className="tabular-nums">{s.letterSpacing}px</span>
          </div>
          <Slider min={-20} max={60} step={1} value={[s.letterSpacing]} onValueChange={([v]) => s.setLetterSpacing(v)} />
        </div>

        {/* Baseline */}
        <div className="flex items-center gap-1 pt-1">
          <MoveVertical className="w-3 h-3 text-muted-foreground" />
          <div className="flex-1 grid grid-cols-4 gap-0.5">
            {BASELINES.map((b) => (
              <button
                key={b.id}
                onClick={() => { haptics.light(); s.setBaseline(b.id); }}
                className={cn(
                  'py-1 rounded text-[9px] font-mono uppercase transition-colors',
                  s.baseline === b.id ? 'bg-primary/20 text-primary' : 'bg-muted/15 text-muted-foreground hover:text-foreground'
                )}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[10px] font-mono">
            <span className="text-muted-foreground">Baseline offset</span>
            <span className="tabular-nums">{s.baselineOffset.toFixed(1)} m</span>
          </div>
          <Slider min={-30} max={30} step={0.5} value={[s.baselineOffset]} onValueChange={([v]) => s.setBaselineOffset(v)} />
        </div>
      </div>

      <Button
        variant="ghost"
        size="sm"
        onClick={() => { haptics.medium(); s.reset(); }}
        className="w-full h-7 text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-destructive"
      >
        Reset transform
      </Button>
    </div>
  );
}

function RotationDockImpl() {
  return (
    <DraggableFloatingPanel
      panelId="rotation-dock"
      initialX={typeof window !== 'undefined' ? Math.max(72, window.innerWidth - 320) : 72}
      initialY={120}
      minimizable
    >
      <RotationDockBody />
    </DraggableFloatingPanel>
  );
}

export default memo(RotationDockImpl);
