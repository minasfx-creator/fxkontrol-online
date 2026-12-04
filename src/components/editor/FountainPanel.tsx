/**
 * FountainPanel — choreographed water fountains in three steps:
 *  1. insert a rig (the 19-nozzle Geiser line of Lagoa da Pampulha) or build
 *     one nozzle at a time (FountainNozzleEditor);
 *  2. pick a pattern + LED colour + length and drop it at the playhead;
 *  3. tune the pump latency measured at rehearsal and check the wind spray
 *     against the pyro barges.
 */
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, Droplets, Plus, Timer, Wind, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { useUndoStore } from '@/store/useUndoStore';
import { FOUNTAIN_COLORS, type FountainColorKey } from '@/data/fountainEffects';
import { DEFAULT_PUMP_RAMP_S } from '@/lib/fountainPhysics';
import FountainNozzleEditor from './FountainNozzleEditor';
import {
  FOUNTAIN_PATTERNS, fountainNozzles, generateFountainPattern, pampulhaRigPositions, sprayRisks,
  type FountainPatternId,
} from '@/lib/fountainShow';

interface FountainPanelProps {
  onClose?: () => void;
}

function Step({ n, title, done, children }: { n: number; title: string; done?: boolean; children: React.ReactNode }) {
  return (
    <section className="p-3 border-b border-border space-y-2.5">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            'w-5 h-5 rounded-full grid place-items-center text-[10px] font-bold',
            done ? 'bg-emerald-500/20 text-emerald-400' : 'bg-primary/20 text-primary',
          )}
        >
          {done ? '✓' : n}
        </span>
        <span className="text-xs font-semibold text-foreground">{title}</span>
      </div>
      {children}
    </section>
  );
}

export default function FountainPanel({ onClose }: FountainPanelProps) {
  const positions = useProjectStore(s => s.positions);
  const currentTime = useProjectStore(s => s.currentTime);
  const wind = useProjectStore(s => s.wind);
  const rampS = useSceneStore(s => s.settings.fountainPumpRampS ?? DEFAULT_PUMP_RAMP_S);
  const updateSettings = useSceneStore(s => s.updateSettings);

  const [pattern, setPattern] = useState<FountainPatternId>('cortina');
  const [color, setColor] = useState<FountainColorKey>('azul');
  const [duration, setDuration] = useState(8);
  const [compensate, setCompensate] = useState(true);

  const nozzles = useMemo(() => fountainNozzles(positions), [positions]);
  const hasRig = nozzles.length > 0;
  const windSpeed = wind.enabled ? wind.speed : 0;
  const risks = useMemo(
    () => (hasRig ? sprayRisks(positions, windSpeed, wind.direction) : []),
    [hasRig, positions, windSpeed, wind.direction],
  );
  const patternInfo = FOUNTAIN_PATTERNS.find(p => p.id === pattern);

  const insertRig = () => {
    const store = useProjectStore.getState();
    const scene = useSceneStore.getState();
    const existing = new Set(store.positions.map(p => p.id));
    const level = scene.settings.waterEnabled ? scene.settings.waterLevel : 0;
    const rig = pampulhaRigPositions({ y: level }).filter(p => !existing.has(p.id));
    if (rig.length === 0) {
      toast.info('O layout Geiser já está no projeto');
      return;
    }
    useUndoStore.getState().checkpoint();
    rig.forEach(p => store.addPosition(p));
    if (!scene.settings.waterEnabled) {
      scene.updateSettings({ waterEnabled: true, waterPreset: 'lake', waterLevel: 0 });
    }
    window.dispatchEvent(new CustomEvent('focus-camera-on-point', { detail: { x: 0, y: 6, z: 0 } }));
    toast.success(`${rig.length} bicos inseridos · linha de 103 m, central 25 m`);
  };

  const insertPattern = () => {
    const store = useProjectStore.getState();
    const items = generateFountainPattern(store.positions, {
      pattern, startTime: store.currentTime, duration, color,
      compensateLatency: compensate, pumpRampS: rampS,
    });
    if (items.length === 0) {
      toast.error('Insira primeiro um layout de fonte');
      return;
    }
    useUndoStore.getState().checkpoint();
    items.forEach(it => store.addTimelineItem(it));
    toast.success(`${patternInfo?.label ?? 'Padrão'} · ${items.length} cues em ${store.currentTime.toFixed(2)}s`, {
      description: compensate && rampS > 0 ? `Bombas comandadas ${rampS.toFixed(2)} s antes para a água chegar no tempo` : undefined,
    });
  };

  return (
    <div className="h-full flex flex-col bg-surface-1 border-l border-border" data-testid="fountain-panel">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border">
        <div className="flex items-center gap-1.5">
          <Droplets className="w-3.5 h-3.5 text-sky-400" />
          <span className="text-xs font-semibold text-foreground">Fontes coreografadas</span>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-muted-foreground hover:text-foreground">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <ScrollArea className="flex-1">
        <Step n={1} title="Layout dos bicos" done={hasRig}>
          {hasRig ? (
            <p className="text-[11px] text-muted-foreground">
              {nozzles.length} bicos no projeto ·{' '}
              {nozzles.filter(n => n.info.kind === 'v').length} V,{' '}
              {nozzles.filter(n => n.info.kind === 'x').length} X,{' '}
              {nozzles.filter(n => n.info.kind === 'central').length} central
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Comece pelo rig da Fonte Geiser: 18 bicos em linha (V fixos e pares X que inclinam ±40°) e o jato central de 25 m.
            </p>
          )}
          <Button size="sm" variant={hasRig ? 'outline' : 'default'} className="w-full h-8 text-xs gap-1.5" onClick={insertRig}>
            <Plus className="w-3.5 h-3.5" /> Inserir layout Geiser Pampulha (19 bicos)
          </Button>
          <FountainNozzleEditor />
        </Step>

        <Step n={2} title="Padrão">
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Padrão da fonte">
            {FOUNTAIN_PATTERNS.map(p => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={pattern === p.id}
                title={p.hint}
                onClick={() => setPattern(p.id)}
                className={cn(
                  'flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors',
                  pattern === p.id
                    ? 'border-sky-400 bg-sky-400/15 text-foreground'
                    : 'border-border bg-surface-2 text-muted-foreground hover:text-foreground hover:border-sky-400/50',
                )}
              >
                <span aria-hidden>{p.icon}</span>
                <span className="truncate">{p.label}</span>
              </button>
            ))}
          </div>
          {patternInfo && <p className="text-[10px] text-muted-foreground">{patternInfo.hint}</p>}

          <div>
            <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Cor do LED</span>
            <div className="mt-1 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor do LED">
              {FOUNTAIN_COLORS.map(c => (
                <button
                  key={c.key}
                  type="button"
                  role="radio"
                  aria-checked={color === c.key}
                  aria-label={c.label}
                  title={c.label}
                  onClick={() => setColor(c.key)}
                  className={cn(
                    'w-6 h-6 rounded-full border-2 transition-transform',
                    color === c.key ? 'border-white scale-110' : 'border-transparent hover:scale-105',
                  )}
                  style={{ background: c.hex, boxShadow: color === c.key ? `0 0 10px ${c.hex}` : undefined }}
                />
              ))}
            </div>
            {(pattern === 'bandeira' || pattern === 'igrejinha') && (
              <p className="mt-1 text-[10px] text-muted-foreground">Este padrão já define as próprias cores.</p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Duração</span>
              <span className="text-[11px] font-mono-code text-foreground">{duration.toFixed(1)} s</span>
            </div>
            <Slider value={[duration]} min={2} max={30} step={0.5} onValueChange={([v]) => setDuration(v)} aria-label="Duração do padrão" />
          </div>

          <label className="flex items-center justify-between gap-2 text-[11px] text-foreground">
            <span>Antecipar pela latência da bomba</span>
            <Switch checked={compensate} onCheckedChange={setCompensate} className="scale-75" aria-label="Antecipar pela latência da bomba" />
          </label>

          <Button size="sm" className="w-full h-8 text-xs gap-1.5 bg-sky-500 hover:bg-sky-400 text-white" onClick={insertPattern} disabled={!hasRig}>
            <Droplets className="w-3.5 h-3.5" /> Inserir no playhead ({currentTime.toFixed(1)} s)
          </Button>
        </Step>

        <Step n={3} title="Ensaio e segurança">
          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-muted-foreground">
                <Timer className="w-3 h-3" /> Latência da bomba
              </span>
              <span className="text-[11px] font-mono-code text-foreground">{rampS.toFixed(2)} s</span>
            </div>
            <Slider
              value={[rampS]} min={0.2} max={3} step={0.05}
              onValueChange={([v]) => updateSettings({ fountainPumpRampS: v })}
              aria-label="Latência da bomba"
            />
            <p className="mt-1 text-[10px] text-muted-foreground">
              Meça no ensaio: tempo do comando até o jato chegar a 90% da altura (bombas reais: 1–3 s). O LED troca de cor na hora.
            </p>
          </div>

          <div className="rounded-md border border-border bg-surface-2 p-2 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] text-foreground">
              <Wind className="w-3.5 h-3.5 text-muted-foreground" />
              {windSpeed > 0 ? `Vento ${windSpeed.toFixed(1)} m/s · ${Math.round(wind.direction)}°` : 'Sem vento (ative em Vento/Câmera)'}
            </div>
            {!hasRig ? null : risks.length === 0 ? (
              <p className="flex items-center gap-1 text-[11px] text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" /> Nenhuma posição de fogos na zona de spray
              </p>
            ) : (
              <ul className="space-y-0.5" aria-label="Posições molhadas pelo spray">
                {risks.map(r => (
                  <li key={r.target} className="flex items-center gap-1 text-[11px] text-amber-400">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {r.target} recebe spray de {r.nozzle} ({r.distance} m) — baixe a altura ou troque o lado.
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Step>
      </ScrollArea>
    </div>
  );
}
