/**
 * FountainNozzleEditor — build a fountain one nozzle at a time.
 *
 * Pick the nozzle (V fixed, X tilting, central), its max height and rest
 * lean, then either tap the water in the 3D view ("Tocar na água") or type
 * X/Z. The selected nozzle can be retyped, re-heighted, tilted or removed.
 */
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Crosshair, MousePointerClick, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { cn } from '@/lib/utils';
import { useProjectStore } from '@/store/useProjectStore';
import { useSceneStore } from '@/store/useSceneStore';
import { useUndoStore } from '@/store/useUndoStore';
import { useFountainPlacementStore } from '@/store/useFountainPlacementStore';
import { editFountainNozzle, makeFountainNozzle, type NozzleSpec2 } from '@/lib/fountainShow';

const KINDS: { kind: NozzleSpec2['kind']; label: string; hint: string }[] = [
  { kind: 'v', label: 'V', hint: 'Jato vertical fixo' },
  { kind: 'x', label: 'X', hint: 'Bico que inclina (servo ±40°)' },
  { kind: 'central', label: 'Central', hint: 'Jato alto único' },
];

function KindPicker({ value, onChange, label }: { value: NozzleSpec2['kind']; onChange: (k: NozzleSpec2['kind']) => void; label: string }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label={label}>
      {KINDS.map(k => (
        <button
          key={k.kind}
          type="button"
          role="radio"
          aria-checked={value === k.kind}
          title={k.hint}
          onClick={() => onChange(k.kind)}
          className={cn(
            'flex-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors',
            value === k.kind ? 'border-sky-400 bg-sky-400/15 text-foreground' : 'border-border bg-surface-2 text-muted-foreground hover:text-foreground',
          )}
        >
          {k.label}
        </button>
      ))}
    </div>
  );
}

function Labeled({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</span>
        <span className="text-[11px] font-mono-code text-foreground">{value}</span>
      </div>
      {children}
    </div>
  );
}

export default function FountainNozzleEditor() {
  const spec = useFountainPlacementStore(s => s.spec);
  const setSpec = useFountainPlacementStore(s => s.setSpec);
  const editorMode = useProjectStore(s => s.editorMode);
  const setEditorMode = useProjectStore(s => s.setEditorMode);
  const selected = useProjectStore(s => s.positions.find(p => p.id === s.selectedPositionId && p.type === 'fountain'));
  const placing = editorMode === 'add-fountain';
  const [xz, setXz] = useState({ x: '0', z: '0' });
  const [placedThisRun, setPlacedThisRun] = useState(0);

  // Count taps while the mode is on, so the button shows progress.
  useEffect(() => {
    if (!placing) { setPlacedThisRun(0); return; }
    const onPlaced = (e: Event) => {
      if ((e as CustomEvent).detail?.type === 'fountain') setPlacedThisRun(n => n + 1);
    };
    window.addEventListener('position-placed', onPlaced);
    return () => window.removeEventListener('position-placed', onPlaced);
  }, [placing]);

  // Leaving the panel ends placement.
  useEffect(() => () => {
    if (useProjectStore.getState().editorMode === 'add-fountain') useProjectStore.getState().setEditorMode('select');
  }, []);

  const ensureWater = () => {
    const scene = useSceneStore.getState();
    if (!scene.settings.waterEnabled) scene.updateSettings({ waterEnabled: true, waterPreset: 'lake', waterLevel: 0 });
  };

  const togglePlacing = () => {
    if (placing) { setEditorMode('select'); return; }
    ensureWater();
    setEditorMode('add-fountain');
    toast.info('Toque na água para colocar cada bico · Esc para terminar');
  };

  const addAt = () => {
    const x = Number(xz.x.replace(',', '.'));
    const z = Number(xz.z.replace(',', '.'));
    if (!Number.isFinite(x) || !Number.isFinite(z)) { toast.error('Coordenadas inválidas'); return; }
    ensureWater();
    const store = useProjectStore.getState();
    const scene = useSceneStore.getState().settings;
    useUndoStore.getState().checkpoint();
    const nozzle = makeFountainNozzle(spec, { x, z, y: scene.waterEnabled ? scene.waterLevel : 0 }, store.positions);
    store.addPosition(nozzle);
    store.selectPosition(nozzle.id);
    toast.success(`${nozzle.name} em (${x}, ${z})`);
  };

  const editSelected = (patch: Partial<NozzleSpec2>) => {
    if (!selected) return;
    useUndoStore.getState().checkpoint();
    useProjectStore.getState().updatePosition(selected.id, editFountainNozzle(selected, patch));
  };

  const removeSelected = () => {
    if (!selected) return;
    useUndoStore.getState().checkpoint();
    useProjectStore.getState().removePosition(selected.id);
    toast.info(`${selected.name} removido`);
  };

  return (
    <div className="rounded-md border border-border bg-surface-2/60 p-2 space-y-2" data-testid="fountain-nozzle-editor">
      <span className="text-[10px] uppercase tracking-wide text-muted-foreground">Ou monte bico a bico</span>
      <KindPicker value={spec.kind} onChange={kind => setSpec({ kind })} label="Tipo do próximo bico" />
      <Labeled label="Altura máx." value={`${spec.maxHeight} m`}>
        <Slider value={[spec.maxHeight]} min={2} max={40} step={0.5} onValueChange={([v]) => setSpec({ maxHeight: v })} aria-label="Altura máxima do bico" />
      </Labeled>
      {spec.kind === 'x' && (
        <Labeled label="Inclinação" value={`${spec.lean ?? 0}°`}>
          <Slider value={[spec.lean ?? 0]} min={-40} max={40} step={1} onValueChange={([v]) => setSpec({ lean: v })} aria-label="Inclinação do bico" />
        </Labeled>
      )}
      <Button
        size="sm"
        variant={placing ? 'default' : 'outline'}
        className={cn('w-full h-8 text-xs gap-1.5', placing && 'bg-sky-500 hover:bg-sky-400 text-white')}
        onClick={togglePlacing}
        aria-pressed={placing}
      >
        <MousePointerClick className="w-3.5 h-3.5" />
        {placing ? `Tocando na água… ${placedThisRun} bico${placedThisRun === 1 ? '' : 's'} · Concluir` : 'Tocar na água para colocar'}
      </Button>
      <div className="flex items-center gap-1">
        <Crosshair className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        <Input aria-label="X (m)" value={xz.x} onChange={e => setXz(v => ({ ...v, x: e.target.value }))} className="h-7 text-[11px] px-1.5" inputMode="decimal" placeholder="X" />
        <Input aria-label="Z (m)" value={xz.z} onChange={e => setXz(v => ({ ...v, z: e.target.value }))} className="h-7 text-[11px] px-1.5" inputMode="decimal" placeholder="Z" />
        <Button size="sm" variant="outline" className="h-7 px-2 text-[11px] gap-1" onClick={addAt}>
          <Plus className="w-3 h-3" /> Bico
        </Button>
      </div>

      {selected && (
        <div className="border-t border-border pt-2 space-y-2" data-testid="fountain-selected-nozzle">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-foreground truncate">{selected.name}</span>
            <button type="button" onClick={removeSelected} aria-label="Remover bico" className="text-muted-foreground hover:text-red-400">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <KindPicker value={selected.fountain?.kind ?? 'v'} onChange={kind => editSelected({ kind })} label="Tipo do bico selecionado" />
          <Labeled label="Altura máx." value={`${selected.fountain?.maxHeight ?? 12} m`}>
            <Slider
              value={[selected.fountain?.maxHeight ?? 12]} min={2} max={40} step={0.5}
              onValueChange={([v]) => useProjectStore.getState().updatePosition(selected.id, editFountainNozzle(selected, { maxHeight: v }))}
              onPointerDown={() => useUndoStore.getState().checkpoint()}
              aria-label="Altura máxima do bico selecionado"
            />
          </Labeled>
          {selected.fountain?.kind === 'x' && (
            <Labeled label="Inclinação em repouso" value={`${Math.round(90 - selected.pitch)}°`}>
              <Slider
                value={[90 - selected.pitch]} min={-40} max={40} step={1}
                onValueChange={([v]) => useProjectStore.getState().updatePosition(selected.id, editFountainNozzle(selected, { lean: v }))}
                onPointerDown={() => useUndoStore.getState().checkpoint()}
                aria-label="Inclinação do bico selecionado"
              />
            </Labeled>
          )}
          <p className="text-[10px] text-muted-foreground">Arraste o bico no 3D para mover. Os padrões usam este bico como os do rig.</p>
        </div>
      )}
    </div>
  );
}
