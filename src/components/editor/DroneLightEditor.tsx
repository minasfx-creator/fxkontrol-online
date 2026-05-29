/**
 * DroneLightEditor — FXK-DRONES
 * Visual editor for drone LED colors, intensity, pulse, and transition mode.
 * Operates on the selected formation or broadcasts to all formations.
 */
import { useCallback, useMemo } from 'react';
import { useProjectStore } from '@/store/useProjectStore';
import { cn } from '@/lib/utils';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Lightbulb, Zap, Layers, RefreshCw } from 'lucide-react';
import type { DroneFormation } from '@/types/projectTypes';

// Quick-access color palette (chemical flame references)
const COLOR_PRESETS = [
  { label: 'Branco',    hex: '#ffffff' },
  { label: 'Vermelho',  hex: '#ff1a1a' },
  { label: 'Verde',     hex: '#00ff55' },
  { label: 'Azul',      hex: '#0088ff' },
  { label: 'Dourado',   hex: '#ffc200' },
  { label: 'Roxo',      hex: '#cc44ff' },
  { label: 'Ciano',     hex: '#00ffee' },
  { label: 'Laranja',   hex: '#ff6600' },
];

const TRANSITION_LABELS: Record<NonNullable<DroneFormation['colorTransition']>, string> = {
  instant:   'Instantâneo',
  linear:    'Linear',
  pulse:     'Pulso',
  rainbow:   'Rainbow',
  wave:      'Onda',
  rgb_cycle: 'RGB Ciclo',
  cascade:   'Cascata',
  sparkle:   'Faísca',
};

const TRANSITION_MODES = Object.entries(TRANSITION_LABELS) as [DroneFormation['colorTransition'], string][];

interface DroneLightEditorProps {
  compact?: boolean;
}

export default function DroneLightEditor({ compact = false }: DroneLightEditorProps) {
  const droneFormations    = useProjectStore(s => s.droneFormations);
  const selectedId         = useProjectStore(s => s.selectedFormationId);
  const updateFormation    = useProjectStore(s => s.updateDroneFormation);

  const selected = useMemo(
    () => droneFormations.find(f => f.id === selectedId) ?? droneFormations[0] ?? null,
    [droneFormations, selectedId],
  );

  const applyAll = useCallback((updates: Partial<Omit<DroneFormation, 'id'>>) => {
    droneFormations.forEach(f => updateFormation(f.id, updates));
  }, [droneFormations, updateFormation]);

  const apply = useCallback((updates: Partial<Omit<DroneFormation, 'id'>>) => {
    if (!selected) return;
    updateFormation(selected.id, updates);
  }, [selected, updateFormation]);

  if (!selected) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-4 text-center">
        <Lightbulb className="w-6 h-6 text-muted-foreground/30" />
        <p className="text-[9px] font-mono text-muted-foreground/40 uppercase tracking-wider">
          Nenhuma formação selecionada
        </p>
      </div>
    );
  }

  const intensity   = selected.ledIntensity  ?? 3.5;
  const pulseFreq   = selected.ledPulseFreq  ?? 0;
  const transition  = selected.colorTransition ?? 'linear';
  const startColor  = selected.color ?? '#00ffcc';
  const endColor    = selected.endColor ?? selected.color ?? '#00ffcc';

  const headerSize  = compact ? 'text-[8px]' : 'text-[10px]';
  const labelSize   = compact ? 'text-[7px]' : 'text-[9px]';
  const valueSize   = compact ? 'text-[8px]' : 'text-[10px]';

  return (
    <div className="flex flex-col gap-2 p-2" style={{ color: 'hsl(165 80% 60%)' }}>

      {/* ── Header ── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Lightbulb className={cn('text-teal-400', compact ? 'w-3 h-3' : 'w-4 h-4')} />
          <span className={cn('font-mono font-bold uppercase tracking-widest', headerSize)}>
            LED · {selected.formationType?.slice(0, 10) || 'FORMAÇÃO'}
          </span>
        </div>
        <Badge variant="outline" className="text-[6px] font-mono border-teal-500/20 text-teal-400/60 h-4 px-1">
          {droneFormations.indexOf(selected) + 1}/{droneFormations.length}
        </Badge>
      </div>

      {/* ── Color Pickers (start → end) ── */}
      <div className="rounded border p-2 flex flex-col gap-2" style={{ borderColor: 'hsl(165 20% 15%)', background: 'hsl(165 6% 7%)' }}>
        <p className={cn('font-mono font-bold uppercase tracking-widest mb-0.5', labelSize)} style={{ color: 'hsl(165 50% 40%)' }}>
          Cor LED
        </p>

        <div className="flex items-center gap-3">
          {/* Start color */}
          <div className="flex flex-col items-center gap-1">
            <span className={cn('font-mono', labelSize)} style={{ color: 'hsl(165 30% 35%)' }}>Início</span>
            <label className="relative cursor-pointer group">
              <div
                className="rounded border-2 transition-transform group-hover:scale-105"
                style={{
                  width: 36, height: 36,
                  backgroundColor: startColor,
                  borderColor: 'hsl(165 40% 20%)',
                  boxShadow: `0 0 10px ${startColor}66`,
                }}
              />
              <input
                type="color"
                value={startColor}
                onChange={e => apply({ color: e.target.value })}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
              />
            </label>
            <span className={cn('font-mono', labelSize)} style={{ color: 'hsl(165 20% 30%)' }}>{startColor}</span>
          </div>

          {/* Arrow */}
          <div className="flex-1 flex items-center">
            <div className="h-[2px] w-full rounded" style={{
              background: `linear-gradient(90deg, ${startColor}, ${endColor})`,
              boxShadow: `0 0 6px ${startColor}44`,
            }} />
          </div>

          {/* End color */}
          <div className="flex flex-col items-center gap-1">
            <span className={cn('font-mono', labelSize)} style={{ color: 'hsl(165 30% 35%)' }}>Fim</span>
            <label className="relative cursor-pointer group">
              <div
                className="rounded border-2 transition-transform group-hover:scale-105"
                style={{
                  width: 36, height: 36,
                  backgroundColor: endColor,
                  borderColor: 'hsl(165 40% 20%)',
                  boxShadow: `0 0 10px ${endColor}66`,
                }}
              />
              <input
                type="color"
                value={endColor}
                onChange={e => apply({ endColor: e.target.value })}
                className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
              />
            </label>
            <span className={cn('font-mono', labelSize)} style={{ color: 'hsl(165 20% 30%)' }}>{endColor}</span>
          </div>
        </div>
      </div>

      {/* ── Quick Palette ── */}
      <div className="rounded border p-2" style={{ borderColor: 'hsl(165 20% 15%)', background: 'hsl(165 6% 7%)' }}>
        <p className={cn('font-mono font-bold uppercase tracking-widest mb-1.5', labelSize)} style={{ color: 'hsl(165 50% 40%)' }}>
          Paleta Rápida
        </p>
        <div className="flex flex-wrap gap-1.5">
          {COLOR_PRESETS.map(preset => (
            <button
              key={preset.hex}
              title={preset.label}
              onClick={() => apply({ color: preset.hex })}
              onContextMenu={e => { e.preventDefault(); apply({ endColor: preset.hex }); }}
              className="relative rounded transition-transform hover:scale-110 active:scale-95 group"
              style={{
                width: 24, height: 24,
                backgroundColor: preset.hex,
                boxShadow: selected.color === preset.hex ? `0 0 8px ${preset.hex}` : 'none',
                border: selected.color === preset.hex ? `2px solid ${preset.hex}` : '2px solid transparent',
              }}
            >
              {/* Tooltip */}
              <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-[6px] font-mono bg-black/80 text-white px-1 py-0.5 rounded opacity-0 group-hover:opacity-100 pointer-events-none whitespace-nowrap z-10">
                {preset.label}
              </span>
            </button>
          ))}
        </div>
        <p className={cn('font-mono mt-1', labelSize)} style={{ color: 'hsl(165 20% 28%)' }}>
          Clique = início · Botão dir. = fim
        </p>
      </div>

      {/* ── Transition Mode ── */}
      <div className="rounded border p-2" style={{ borderColor: 'hsl(165 20% 15%)', background: 'hsl(165 6% 7%)' }}>
        <p className={cn('font-mono font-bold uppercase tracking-widest mb-1.5', labelSize)} style={{ color: 'hsl(165 50% 40%)' }}>
          Transição
        </p>
        <div className="flex flex-wrap gap-1">
          {TRANSITION_MODES.map(([mode, label]) => (
            <button
              key={mode}
              onClick={() => apply({ colorTransition: mode })}
              className={cn(
                'px-2 py-0.5 rounded border font-mono transition-all',
                labelSize,
                transition === mode
                  ? 'border-teal-500/60 bg-teal-500/15 text-teal-300'
                  : 'border-teal-500/10 bg-transparent text-teal-400/40 hover:border-teal-500/30 hover:text-teal-400/70',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Intensity ── */}
      <div className="rounded border p-2" style={{ borderColor: 'hsl(165 20% 15%)', background: 'hsl(165 6% 7%)' }}>
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5">
            <Zap className={cn('text-teal-400', compact ? 'w-3 h-3' : 'w-3.5 h-3.5')} />
            <p className={cn('font-mono font-bold uppercase tracking-widest', labelSize)} style={{ color: 'hsl(165 50% 40%)' }}>
              Intensidade LED
            </p>
          </div>
          <span className={cn('font-mono font-bold tabular-nums', valueSize)} style={{ color: 'hsl(165 100% 60%)' }}>
            {intensity.toFixed(1)}×
          </span>
        </div>
        <Slider
          min={0.5}
          max={10}
          step={0.1}
          value={[intensity]}
          onValueChange={([v]) => apply({ ledIntensity: v })}
          className="w-full"
        />
        <div className="flex justify-between mt-0.5">
          <span className={cn('font-mono', labelSize)} style={{ color: 'hsl(165 20% 28%)' }}>0.5 dim</span>
          <span className={cn('font-mono', labelSize)} style={{ color: 'hsl(165 20% 28%)' }}>10 HDR</span>
        </div>
      </div>

      {/* ── Pulse Frequency ── */}
      <div className="rounded border p-2" style={{ borderColor: 'hsl(165 20% 15%)', background: 'hsl(165 6% 7%)' }}>
        <div className="flex items-center justify-between mb-1.5">
          <div className="flex items-center gap-1.5">
            <RefreshCw className={cn('text-teal-400', compact ? 'w-3 h-3' : 'w-3.5 h-3.5')} />
            <p className={cn('font-mono font-bold uppercase tracking-widest', labelSize)} style={{ color: 'hsl(165 50% 40%)' }}>
              Pulso
            </p>
          </div>
          <span className={cn('font-mono font-bold tabular-nums', valueSize)} style={{ color: 'hsl(165 100% 60%)' }}>
            {pulseFreq === 0 ? 'OFF' : `${pulseFreq.toFixed(1)} Hz`}
          </span>
        </div>
        <Slider
          min={0}
          max={10}
          step={0.1}
          value={[pulseFreq]}
          onValueChange={([v]) => apply({ ledPulseFreq: v })}
          className="w-full"
        />
        <div className="flex justify-between mt-0.5">
          <span className={cn('font-mono', labelSize)} style={{ color: 'hsl(165 20% 28%)' }}>Static</span>
          <span className={cn('font-mono', labelSize)} style={{ color: 'hsl(165 20% 28%)' }}>10 Hz strobe</span>
        </div>
      </div>

      {/* ── Apply to All ── */}
      <div className="flex gap-1.5 mt-1">
        <button
          onClick={() => applyAll({
            color: startColor,
            endColor,
            colorTransition: transition,
            ledIntensity: intensity,
            ledPulseFreq: pulseFreq,
          })}
          className={cn(
            'flex-1 flex items-center justify-center gap-1.5 rounded border font-mono font-bold uppercase tracking-wider transition-all active:scale-[0.97]',
            labelSize,
          )}
          style={{
            borderColor: 'hsl(165 40% 20%)',
            background: 'hsl(165 10% 9%)',
            color: 'hsl(165 70% 50%)',
            padding: compact ? '4px 8px' : '6px 12px',
          }}
          onMouseEnter={e => (e.currentTarget.style.background = 'hsl(165 15% 12%)')}
          onMouseLeave={e => (e.currentTarget.style.background = 'hsl(165 10% 9%)')}
        >
          <Layers className="w-3 h-3" />
          Aplicar em Todas
        </button>
      </div>

    </div>
  );
}
