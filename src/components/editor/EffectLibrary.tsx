import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import CakeBuilder from './CakeBuilder';
import { Search, ChevronDown, ChevronRight, Flame, Sparkles, Radio, Shapes, Wand2, Zap, Lightbulb, Droplets, Bomb, CandlestickChart as Candle, Waves, Box, GripVertical, Clock, MapPin, Ruler, List, LayoutGrid, Hash, Plus, RotateCw, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useProjectStore } from '@/store/useProjectStore';
import { EFFECT_LIBRARY, type Effect } from '@/data/effectLibrary';
import { FINALE_SHELL_PRESET_EFFECTS } from '@/data/finaleShellPresetEffects';
import { FWE_UPLOADED_EFFECTS } from '@/data/fweUploadedEffects';
import { FWSIM_BUILTIN_EFFECTS } from '@/data/fwsimBuiltinPresets';
import { FWE_MINE_EFFECTS } from '@/data/fweMineCatalog';
import { getStandardEffects, STANDARD_EFFECTS_META } from '@/data/standardEffectsCatalog';
import { TAIL_COMPONENTS_META } from '@/data/tailComponentCatalog';
import { getFinaleEffects, FINALE_LIBRARIES_META } from '@/data/effectsLibraries';
import { parseFweXml } from '@/data/fweImporter';
import { useImportedFweStore } from '@/store/useImportedFweStore';
import { cn } from '@/lib/utils';
import { resolveEffectThumb } from '@/data/effectThumbnails';
import { familyIconsForPart } from '@/data/effectFamilyIcons';
import EffectPreview3D from './EffectPreview3D';
import { EFFECT_FAMILIES, compareEffectsForLibrary, effectFamily, effectSource, familyInfo, type EffectFamily, type EffectSource } from '@/data/effectTaxonomy';
import { CALIBER_OPTIONS, hasCaliber, withCaliber } from '@/lib/effectCaliber';
import { parseVDL, vdlToEffect } from '@/lib/vdlParser';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';

// Library drawers: one per device family, whatever library the effect came from.
const FAMILY_ICONS: Partial<Record<EffectFamily, typeof Flame>> = {
  bombas: Flame, baterias: Box, minas: Bomb, cometas: Sparkles, velas: Candle, foguetes: Sparkles,
  leques: Sparkles, cascatas: Waves, vulcoes: RotateCw, girandolas: RotateCw, chamas: Flame,
  co2: Droplets, faiscas_frias: Sparkles, confete: Sparkles, atmosfera: Droplets, fontes: Waves,
  laser: Zap, luz: Lightbulb, drones: Radio,
};
const CATEGORIES = EFFECT_FAMILIES.map(f => ({ key: f.key, label: f.label, icon: FAMILY_ICONS[f.key] ?? Box, accent: f.accent }));
const SOURCES: EffectSource[] = ['FXKontrol', 'Finale', 'FWsim', 'Showven', 'Lidu', 'Magic', 'Winda', 'Amazon', 'Importado'];


type FilterType = 'all' | 'firework' | 'drone' | 'sfx' | 'laser' | 'light' | 'water';
type ViewMode = 'list' | 'table';

const FILTER_CHIPS: { key: FilterType; label: string; icon: typeof Flame }[] = [
  { key: 'all', label: 'ALL', icon: Box },
  { key: 'firework', label: 'PYRO', icon: Flame },
  { key: 'sfx', label: 'SFX', icon: Droplets },
  { key: 'laser', label: 'LASER', icon: Zap },
  { key: 'light', label: 'LIGHT', icon: Lightbulb },
  { key: 'water', label: 'ÁGUA', icon: Waves },
  { key: 'drone', label: 'DRONE', icon: Radio },
];


/** Display label for a partType (Finale/FWsim canonical names). */
const FAMILY_LABEL: Record<string, string> = {
  shell: 'Shell',
  mine: 'Mine',
  cake: 'Cake',
  comet: 'Comet',
  candle: 'Roman Candle',
  fan: 'Fan',
  gerb: 'Gerb',
  flame: 'Flame',
  rocket: 'Rocket',
  waterfall: 'Waterfall',
  strobe: 'Strobe',
  ground: 'GroundShellFlash',
  set_piece: 'Set Piece',
  girandola: 'Girandola',
  single_shot: 'Single Shot',
  formation: 'Formation',
  drone: 'Drone',
  laser: 'Laser',
  light: 'Light',
  sfx: 'SFX',
};

/* ─── Finale 3D-style Table Row ─── */
function EffectTableRow({ effect, index, usageCount }: { effect: Effect; index: number; usageCount: number }) {
    const selectedEffectId = useProjectStore(s => s.selectedEffectId);
  const selectEffect = useProjectStore(s => s.selectEffect);
  const addTimelineItem = useProjectStore(s => s.addTimelineItem);
  const currentTime = useProjectStore(s => s.currentTime);
  const positions = useProjectStore(s => s.positions);
  const selectedPositionId = useProjectStore(s => s.selectedPositionId);
  const selectedPositionIds = useProjectStore(s => s.selectedPositionIds);
  const isSelected = selectedEffectId === effect.id;
  const isPyro = effect.type === 'firework';
  const vdl = useMemo(() => isPyro ? parseVDL(`${effect.caliber || 4}in ${effect.name}`) : null, [effect, isPyro]);
  const [flashFeedback, setFlashFeedback] = useState(false);

  const handleAdd = useCallback(() => {
    const validType = isPyro || effect.type === 'sfx' ? 'pyro' : effect.type === 'drone' ? 'drone-pad' : null;

    let targetIds = selectedPositionIds.length > 0
      ? selectedPositionIds.filter(id => {
          const p = positions.find(pp => pp.id === id);
          return validType ? p?.type === validType : true;
        })
      : selectedPositionId && positions.find(p => p.id === selectedPositionId)?.type === (validType || positions.find(pp => pp.id === selectedPositionId)?.type)
        ? [selectedPositionId]
        : [];

    if (targetIds.length === 0) {
      const store = useProjectStore.getState();
      const posType = effect.type === 'drone' ? 'drone-pad' as const : 'pyro' as const;
      const prefix = effect.type === 'drone' ? 'PAD' : 'POS';
      const count = store.positions.filter(p => p.type === posType).length + 1;
      const id = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      store.addPosition({
        id,
        name: `${prefix}-${count.toString().padStart(3, '0')}`,
        type: posType,
        x: Math.round((Math.random() - 0.5) * 16 * 10) / 10,
        y: 0,
        z: Math.round((Math.random() - 0.5) * 8 * 10) / 10,
        heading: 0, pitch: 85, roll: 0,
        color: effect.type === 'drone' ? '#00B4D8' : '#FF6B35',
      });
      store.selectPosition(id);
      targetIds = [id];
    }

    targetIds.forEach((posId, i) => {
      const pos = positions.find(p => p.id === posId);
      if (!pos) return;
      addTimelineItem({
        id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${i}`,
        effectId: effect.id,
        startTime: currentTime,
        trackIndex: effect.type === 'firework' ? 0 : effect.type === 'drone' ? 1 : 2,
        position: { x: pos.x, y: pos.y, z: pos.z },
        positionId: posId,
        positionIds: targetIds.length > 1 ? targetIds : undefined,
        positionName: pos.name,
        notes: `VDL: ${effect.caliber || 4}" ${effect.name}`,
      });
    });
    toast.success(`${effect.name} → ${targetIds.length} pos @ ${currentTime.toFixed(1)}s`);
    if (isPyro && targetIds.length > 0) {
      useProjectStore.getState().setEditorMode('adjust-angles');
    }
    setFlashFeedback(true);
    setTimeout(() => setFlashFeedback(false), 800);
  }, [effect, currentTime, positions, selectedPositionId, selectedPositionIds, addTimelineItem, isPyro]);

  const handleDragStart = useCallback((e: React.DragEvent) => {
    e.dataTransfer.setData('application/effect-id', effect.id);
    e.dataTransfer.effectAllowed = 'copy';
  }, [effect.id]);

  return (
    <tr
      draggable
      onDragStart={handleDragStart}
      onClick={() => selectEffect(effect.id)}
      onDoubleClick={handleAdd}
      className={cn(
        "cursor-pointer transition-colors group text-[10px]",
        flashFeedback && "bg-success/15 transition-none",
        isSelected
          ? "bg-primary/10"
          : index % 2 === 0
            ? "bg-transparent hover:bg-muted/30"
            : "bg-muted/8 hover:bg-muted/30"
      )}
    >
      {/* Line # */}
      <td className="px-1.5 py-[5px] text-muted-foreground/30 font-mono-code text-right w-8 tabular-nums">
        {index + 1}
      </td>
      {/* Thumbnail */}
      <td className="px-1 py-[5px] w-6">
        {(() => {
          const thumb = resolveEffectThumb(effect);
          return thumb ? (
            <div
              className="w-4 h-4 rounded-sm overflow-hidden ring-1 ring-border/30 bg-black/60"
              style={{ boxShadow: `0 0 6px ${effect.color}55` }}
            >
              <img src={thumb} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
            </div>
          ) : (
            <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: effect.color, boxShadow: `0 0 6px ${effect.color}44` }} />
          );
        })()}
      </td>
      {/* Part type badge */}
      <td className="px-1 py-[5px] w-10">
        {isPyro && (
          <span className="text-[7px] font-bold px-1 py-0.5 rounded bg-accent/12 text-accent uppercase tracking-wider">
            {familyInfo(effectFamily(effect)).short}
          </span>
        )}
      </td>
      {/* Effect name */}
      <td className="px-1.5 py-[5px] font-medium text-foreground truncate max-w-[120px]">
        <span>{effect.name}</span>
        {/* VDL feature badges */}
        <span className="ml-1 inline-flex gap-0.5">
          {vdl?.hasPistil && <span className="text-[7px] bg-accent/15 text-accent px-1 rounded" title="Pistil">◎</span>}
          {vdl?.colorTransition && vdl.colorTransition !== 'none' && <span className="text-[7px] bg-primary/15 text-primary px-1 rounded" title="Color change">↔</span>}
          {vdl?.fallingLeaves && <span className="text-[7px] bg-green-500/15 text-green-400 px-1 rounded" title="Falling leaves">🍂</span>}
          {vdl?.trailType && vdl.trailType !== 'none' && <span className="text-[7px] bg-yellow-500/15 text-yellow-400 px-1 rounded" title={vdl.trailType}>✦</span>}
        </span>
      </td>
      {/* Caliber */}
      <td className="px-1.5 py-[5px] text-accent/70 font-mono-code text-center w-8">
        {isPyro ? `${effect.caliber || 4}"` : '—'}
      </td>
      {/* Duration */}
      <td className="px-1.5 py-[5px] text-muted-foreground/60 font-mono-code text-right w-10 tabular-nums">
        {effect.duration}s
      </td>
      {/* Type badge */}
      <td className="px-1.5 py-[5px] w-12">
        <span className={cn(
          "px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider",
          effect.type === 'firework' && "bg-accent/15 text-accent",
          effect.type === 'drone' && "bg-primary/15 text-primary",
          effect.type === 'sfx' && "bg-cyan-500/15 text-cyan-400",
          effect.type === 'laser' && "bg-green-500/15 text-green-400",
          effect.type === 'light' && "bg-yellow-500/15 text-yellow-400",
        )}>
          {effect.type === 'firework' ? 'PY' : effect.type.slice(0, 2).toUpperCase()}
        </span>
      </td>
      {/* Position usage count */}
      <td className="px-1 py-[5px] text-center w-8">
        {usageCount > 0 ? (
          <span className="text-[8px] font-bold px-1.5 py-0.5 rounded-full bg-primary/12 text-primary tabular-nums">
            ×{usageCount}
            {flashFeedback && <span className="text-success ml-0.5 animate-pulse">+1</span>}
          </span>
        ) : (
          <span className="text-muted-foreground/20">—</span>
        )}
      </td>
    </tr>
  );
}

/* ─── Classic Card Row (existing style, compact) ─── */
function EffectCard({ effect }: { effect: Effect }) {
    const selectedEffectId = useProjectStore(s => s.selectedEffectId);
  const selectEffect = useProjectStore(s => s.selectEffect);
  const addTimelineItem = useProjectStore(s => s.addTimelineItem);
  const currentTime = useProjectStore(s => s.currentTime);
  const positions = useProjectStore(s => s.positions);
  const selectedPositionId = useProjectStore(s => s.selectedPositionId);
  const selectedPositionIds = useProjectStore(s => s.selectedPositionIds);
  const [isDragging, setIsDragging] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selectedCaliber, setSelectedCaliber] = useState(effect.caliber || 4);
  const canPickCaliber = hasCaliber(effect);
  const [fireTime, setFireTime] = useState<number | ''>('');
  const isSelected = selectedEffectId === effect.id;

  const handleAdd = useCallback((overrideTime?: number) => {
    const isPyroEffect = effect.type === 'firework' || effect.type === 'sfx';
    const isDroneEffect = effect.type === 'drone';
    const isLaserOrLight = effect.type === 'laser' || effect.type === 'light';
    const validType = isPyroEffect ? 'pyro' : isDroneEffect ? 'drone-pad' : null;

    let targetIds = selectedPositionIds.length > 0
      ? selectedPositionIds.filter(id => {
          const p = positions.find(pp => pp.id === id);
          return validType ? p?.type === validType : true;
        })
      : selectedPositionId && positions.find(p => p.id === selectedPositionId)?.type === (validType || positions.find(pp => pp.id === selectedPositionId)?.type)
        ? [selectedPositionId]
        : [];

    if (targetIds.length === 0) {
      const store = useProjectStore.getState();
      const posType = isDroneEffect ? 'drone-pad' as const : 'pyro' as const;
      const prefix = isDroneEffect ? 'PAD' : isLaserOrLight ? 'FIX' : 'POS';
      const count = store.positions.filter(p => p.type === posType).length + 1;
      const id = `pos-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const spawnX = (Math.random() - 0.5) * 16;
      const spawnZ = (Math.random() - 0.5) * 8;
      store.addPosition({
        id,
        name: `${prefix}-${count.toString().padStart(3, '0')}`,
        type: posType,
        x: Math.round(spawnX * 10) / 10,
        y: 0,
        z: Math.round(spawnZ * 10) / 10,
        heading: 0, pitch: 85, roll: 0,
        color: isDroneEffect ? '#00B4D8' : isLaserOrLight ? '#FFDD44' : '#FF6B35',
      });
      store.selectPosition(id);
      targetIds = [id];
    }

    const actualTime = overrideTime ?? currentTime;

    targetIds.forEach((posId, i) => {
      const pos = positions.find(p => p.id === posId);
      if (!pos) return;
      addTimelineItem({
        id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${i}`,
        effectId: effect.id,
        startTime: actualTime,
        trackIndex: effect.type === 'firework' ? 0 : effect.type === 'drone' ? 1 : 2,
        position: { x: pos.x, y: pos.y, z: pos.z },
        positionId: posId,
        positionIds: targetIds.length > 1 ? targetIds : undefined,
        positionName: pos.name,
        ...(canPickCaliber && selectedCaliber !== (effect.caliber || 4) ? { caliberOverride: selectedCaliber } : {}),
        notes: canPickCaliber ? `${selectedCaliber}" ${effect.name}` : undefined,
      });
    });

    const shown = canPickCaliber ? withCaliber(effect, selectedCaliber) : effect;
    toast.success(`${shown.name} → ${targetIds.length} pos @ ${actualTime.toFixed(1)}s`, {
      description: canPickCaliber && shown.heightMeters ? `Altura ≈ ${shown.heightMeters} m${shown.safetyDistance ? ` · segurança ${shown.safetyDistance} m` : ''}` : undefined,
    });
  }, [effect, selectedCaliber, canPickCaliber, currentTime, positions, selectedPositionId, selectedPositionIds, addTimelineItem]);

  const handleDoubleClick = () => handleAdd();

  const handleDragStart = useCallback((e: React.DragEvent) => {
    e.dataTransfer.setData('application/effect-id', effect.id);
    e.dataTransfer.effectAllowed = 'copy';
    setIsDragging(true);
  }, [effect.id]);

  const handleDragEnd = useCallback(() => setIsDragging(false), []);

  const typeAccent: Record<string, string> = {
    laser: 'hsl(120, 80%, 50%)',
    sfx: 'hsl(190, 90%, 55%)',
    light: 'hsl(50, 95%, 55%)',
    firework: 'hsl(18, 100%, 55%)',
    drone: 'hsl(195, 100%, 50%)',
  };
  const accentColor = typeAccent[effect.type] || 'hsl(var(--muted))';
  const isPyro = effect.type === 'firework';

  return (
    <div className="group">
      <button
        draggable="true"
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onClick={() => { selectEffect(effect.id); setExpanded(!expanded); }}
        onDoubleClick={handleDoubleClick}
        className={cn(
          "w-full flex items-center gap-2 px-2 py-[7px] rounded-xl text-left transition-all relative overflow-hidden",
          isSelected
            ? "bg-primary/8 ring-1 ring-primary/15"
            : "hover:bg-surface-2/60",
          isDragging && "opacity-40 scale-95"
        )}
      >
        <div className="absolute left-0 top-1 bottom-1 w-[3px] rounded-full transition-opacity" style={{ backgroundColor: accentColor, opacity: isSelected ? 1 : 0.3 }} />
        <GripVertical className="w-3 h-3 text-muted-foreground/15 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ml-1" />
        {(() => {
          const thumb = resolveEffectThumb(effect);
          return thumb ? (
            <div
              className="w-5 h-5 rounded-md flex-shrink-0 overflow-hidden ring-1 ring-border/30 bg-black/60"
              style={{ boxShadow: `0 0 8px ${effect.color}55` }}
            >
              <img src={thumb} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
            </div>
          ) : (
            <div className="w-3.5 h-3.5 rounded-md flex-shrink-0" style={{ backgroundColor: effect.color, boxShadow: `0 0 8px ${effect.color}33` }} />
          );
        })()}
          <div className="flex-1 min-w-0">
          <p className="truncate text-[11px] font-medium leading-tight text-foreground">{effect.name}</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            {isPyro && effect.caliber ? <span className="text-[9px] text-accent/60 font-mono-code font-semibold">{effect.caliber}"</span> : null}
            {isPyro && (
              <span className="text-[7px] px-1 py-0.5 rounded bg-accent/10 text-accent/60 font-bold uppercase">
                {familyInfo(effectFamily(effect)).short}
              </span>
            )}
            <span className="text-[9px] text-muted-foreground/50 font-mono-code">{effect.duration}s</span>
            {effectSource(effect) !== 'FXKontrol' && (
              <span className="text-[8px] text-muted-foreground/40 truncate" title="Biblioteca de origem">{effectSource(effect)}</span>
            )}
          </div>
        </div>
        <ChevronRight className={cn("w-3 h-3 text-muted-foreground/30 transition-transform", expanded && isSelected && "rotate-90")} />
      </button>

      {/* Expanded VDL Controls */}
      {expanded && isSelected && (
        <div className="mx-2 mb-1 mt-0.5 p-2.5 rounded-xl bg-surface-0/80 border border-border/15 space-y-2 animate-fxk-slide-down">
          {(effect.finalePresetUrl || effect.type === 'firework' || effect.type === 'sfx') && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[9px] text-muted-foreground font-semibold uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                Pré-visualização 3D · sync c/ tempo
              </div>
              <EffectPreview3D effect={effect} height={132} />
            </div>
          )}
          {isPyro && canPickCaliber && (
            <div className="space-y-1">
              <div className="flex items-center gap-1 text-[9px] text-muted-foreground font-semibold uppercase tracking-wider">
                <Ruler className="w-3 h-3" />
                Calibre
                {(() => {
                  const sized = withCaliber(effect, selectedCaliber);
                  return sized.heightMeters ? (
                    <span className="ml-auto normal-case tracking-normal font-mono-code text-accent/80">
                      ≈{sized.heightMeters} m{sized.safetyDistance ? ` · seg. ${sized.safetyDistance} m` : ''}
                    </span>
                  ) : null;
                })()}
              </div>
              <div className="flex gap-1">
                {CALIBER_OPTIONS.map(cal => (
                  <button
                    key={cal}
                    onClick={(e) => { e.stopPropagation(); setSelectedCaliber(cal); }}
                    className={cn(
                      "flex-1 py-1.5 rounded-lg text-[10px] font-semibold transition-all",
                      selectedCaliber === cal
                        ? "bg-accent/15 text-accent border border-accent/30"
                        : "bg-surface-1 text-muted-foreground/60 border border-transparent hover:bg-surface-2"
                    )}
                  >
                    {cal}"
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <div className="flex items-center gap-1 text-[9px] text-muted-foreground font-semibold uppercase tracking-wider">
              <Clock className="w-3 h-3" />
              Tempo (s)
            </div>
            <div className="flex gap-1.5">
              <input
                type="number"
                step={0.1}
                min={0}
                placeholder={`${currentTime.toFixed(1)}`}
                value={fireTime}
                onClick={e => e.stopPropagation()}
                onChange={e => setFireTime(e.target.value === '' ? '' : parseFloat(e.target.value))}
                className="flex-1 h-7 px-2 rounded-lg text-[11px] bg-surface-1 border border-border/20 text-foreground font-mono-code outline-none focus:border-primary/40"
              />
              <button
                onClick={(e) => { e.stopPropagation(); setFireTime(currentTime); }}
                className="px-2 h-7 rounded-lg text-[9px] bg-surface-1 text-muted-foreground hover:text-primary border border-border/20 font-mono-code transition-colors"
              >
                NOW
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 text-[9px] text-muted-foreground/50 font-mono-code">
            <MapPin className="w-3 h-3" />
            {selectedPositionIds.length > 0
              ? `${selectedPositionIds.length} posições selecionadas`
              : selectedPositionId
                ? `Posição: ${positions.find(p => p.id === selectedPositionId)?.name || selectedPositionId}`
                : 'Auto-criar posição'}
          </div>

          <button
            onClick={(e) => { e.stopPropagation(); handleAdd(typeof fireTime === 'number' ? fireTime : undefined); }}
            className="w-full h-8 rounded-xl bg-primary/15 text-primary text-[11px] font-semibold hover:bg-primary/25 transition-all flex items-center justify-center gap-1.5 border border-primary/20"
          >
            <Flame className="w-3.5 h-3.5" />
            Adicionar {canPickCaliber ? withCaliber(effect, selectedCaliber).name : effect.name}
          </button>
        </div>
      )}
    </div>
  );
}

/* ─── Table View wrapper with usage counts ─── */
function EffectTableView({ effects }: { effects: Effect[] }) {
    const timelineItems = useProjectStore(s => s.timelineItems);
  const usageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    timelineItems.forEach(item => {
      counts[item.effectId] = (counts[item.effectId] || 0) + 1;
    });
    return counts;
  }, [timelineItems]);

  return (
    <div className="py-1">
      <table className="w-full border-collapse">
        <thead>
          <tr className="text-[8px] uppercase tracking-wider text-muted-foreground/40 font-display border-b border-border/10">
            <th className="px-1.5 py-1.5 text-right w-8"><Hash className="w-2.5 h-2.5 inline" /></th>
            <th className="px-1 py-1.5 w-5"></th>
            <th className="px-1.5 py-1.5 text-left">Effect</th>
            <th className="px-1.5 py-1.5 text-center w-8">Cal</th>
            <th className="px-1.5 py-1.5 text-right w-10">Dur</th>
            <th className="px-1.5 py-1.5 w-12">Type</th>
            <th className="px-1 py-1.5 text-center w-8">Pos</th>
          </tr>
        </thead>
        <tbody>
          {effects.map((effect, i) => (
            <EffectTableRow key={effect.id} effect={effect} index={i} usageCount={usageCounts[effect.id] || 0} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function EffectLibrary() {
  const [search, setSearch] = useState('');
  const selectedEffectId = useProjectStore(state => state.selectedEffectId);
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem('fxk-library-favorites') ?? '[]');
      if (Array.isArray(stored)) return new Set(stored.filter((id): id is string => typeof id === 'string'));
    } catch { /* preferences unavailable */ }
    return new Set<string>();
  });
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [recentOnly, setRecentOnly] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem('fxk-library-recent') ?? '[]');
      if (Array.isArray(stored)) return [...new Set(stored.filter((id): id is string => typeof id === 'string'))].slice(0, 30);
    } catch { /* preferences unavailable */ }
    return [];
  });
  const lastRecordedSelection = useRef<string | null>(null);
  useEffect(() => {
    try { localStorage.setItem('fxk-library-recent', JSON.stringify(recentIds)); } catch { /* preferences unavailable */ }
  }, [recentIds]);
  useEffect(() => {
    try { localStorage.setItem('fxk-library-favorites', JSON.stringify([...favorites])); } catch { /* preferences unavailable */ }
  }, [favorites]);
  const toggleFavorite = useCallback((id: string) => {
    setFavorites(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);
  const [vdlInput, setVdlInput] = useState('');
  const [openCategories, setOpenCategories] = useState<Set<string>>(new Set(['bombas']));
  const [typeFilter, setTypeFilter] = useState<FilterType>('all');
  const [familyFilter, setFamilyFilter] = useState<Set<string>>(new Set());
  const [sourceFilter, setSourceFilter] = useState<EffectSource | 'all'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [createVdl, setCreateVdl] = useState('');
    const addTimelineItem = useProjectStore(s => s.addTimelineItem);
  const currentTime = useProjectStore(s => s.currentTime);
  const positions = useProjectStore(s => s.positions);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fweInputRef = useRef<HTMLInputElement>(null);
  const importedFweEffects = useImportedFweStore(s => s.effects);
  const addImportedFwe = useImportedFweStore(s => s.addOrReplace);

  const handleFweUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let okCount = 0;
    let failCount = 0;
    for (const file of Array.from(files)) {
      if (!/\.fwe$/i.test(file.name)) {
        failCount++;
        continue;
      }
      try {
        const xml = await file.text();
        const result = parseFweXml(xml, file.name);
        if (result.ok && result.effect) {
          addImportedFwe(result.effect);
          okCount++;
        } else {
          failCount++;
          if (result.errors[0]) toast.error(`${file.name}: ${result.errors[0]}`);
        }
      } catch (e) {
        failCount++;
        toast.error(`${file.name}: ${(e as Error).message}`);
      }
    }
    if (okCount > 0) toast.success(`Imported ${okCount} .fwe effect${okCount > 1 ? 's' : ''}`);
    if (failCount > 0 && okCount === 0) toast.error(`Failed to import ${failCount} file(s)`);
    if (fweInputRef.current) fweInputRef.current.value = '';
  }, [addImportedFwe]);

  // C-key quick search (Finale 3D behavior)
  useEffect(() => {
    const handler = () => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    };
    window.addEventListener('focus-effect-search', handler);
    return () => window.removeEventListener('focus-effect-search', handler);
  }, []);

  // Escape clears the search without affecting the project.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (document.activeElement !== searchInputRef.current || e.key !== 'Escape') return;
      e.preventDefault();
      setSearch('');
      searchInputRef.current?.blur();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const toggleCategory = (key: string) => {
    setOpenCategories((prev) => {
      const next = new Set(prev);
      next.has(key) ? next.delete(key) : next.add(key);
      return next;
    });
  };

  // Merge core effects + canonical Finale shell presets (rev1..rev6).
  // De-duped by id so re-runs stay stable; ids are namespaced
  // ("finale-shell-<id>") so collisions with EFFECT_LIBRARY can't occur.
  const fullLibrary = useMemo<Effect[]>(() => {
    const seen = new Set<string>();
    const merged: Effect[] = [];
    // Imported (runtime) entries last so they override the curated
    // catalog when ids collide (re-import = update in place).
    // Order: curated catalog → finale shell presets → FWsim built-ins (44 .fwe) →
    // user-uploaded curated → runtime-imported. EFFECT_LIBRARY wins on id collision
    // because it iterates first; dedup-by-id below preserves that.
    // Order: curated → shell presets → FWsim built-ins → 5 Finale libs (527 parts) →
    // user-uploaded → runtime-imported. First seen wins (curated retains authority).
    for (const e of [
      ...EFFECT_LIBRARY,
      ...FINALE_SHELL_PRESET_EFFECTS,
      ...FWSIM_BUILTIN_EFFECTS,
      ...FWE_MINE_EFFECTS,
      ...getStandardEffects(),
      ...getFinaleEffects(),
      ...FWE_UPLOADED_EFFECTS,
      ...importedFweEffects,
    ]) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      merged.push(e);
    }
    return merged;
  }, [importedFweEffects]);

  const selectedCatalogEffect = useMemo(() => fullLibrary.find(effect => effect.id === selectedEffectId), [fullLibrary, selectedEffectId]);
  useEffect(() => {
    if (!selectedCatalogEffect || lastRecordedSelection.current === selectedCatalogEffect.id) return;
    lastRecordedSelection.current = selectedCatalogEffect.id;
    setRecentIds(prev => [selectedCatalogEffect.id, ...prev.filter(id => id !== selectedCatalogEffect.id)].slice(0, 30));
  }, [selectedCatalogEffect]);
  const recentCount = useMemo(() => fullLibrary.filter(effect => recentIds.includes(effect.id)).length, [fullLibrary, recentIds]);
  const favoriteCount = useMemo(() => fullLibrary.filter(effect => favorites.has(effect.id)).length, [fullLibrary, favorites]);

  const filteredEffects = useMemo(() => {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const tokens = normalize(search.trim()).split(/\s+/).filter(Boolean);
    return fullLibrary.filter((e) => {
      if (favoritesOnly && !favorites.has(e.id)) return false;
      if (recentOnly && !recentIds.includes(e.id)) return false;
      if (typeFilter !== 'all' && e.type !== typeFilter) return false;
      if (sourceFilter !== 'all' && effectSource(e) !== sourceFilter) return false;
      if (familyFilter.size > 0) {
        const fam = e.partType ?? e.type;
        if (!familyFilter.has(fam)) return false;
      }
      if (tokens.length) {
        const hay = [
          e.name,
          e.category,
          e.partType ?? '',
          e.pattern ?? '',
          FAMILY_LABEL[e.partType ?? ''] ?? '',
          familyInfo(effectFamily(e)).label,
          effectSource(e),
        ].join(' ');
        const normalized = normalize(hay);
        if (!tokens.every(token => normalized.includes(token))) return false;
      }
      return true;
    });
  }, [fullLibrary, typeFilter, familyFilter, sourceFilter, search, favoritesOnly, favorites, recentOnly, recentIds]);

  // Effects per drawer, ordered by caliber then name.
  const effectsByFamily = useMemo(() => {
    const groups = new Map<string, Effect[]>();
    for (const e of filteredEffects) {
      const fam = effectFamily(e);
      const list = groups.get(fam);
      if (list) list.push(e); else groups.set(fam, [e]);
    }
    for (const list of groups.values()) list.sort(compareEffectsForLibrary);
    return groups;
  }, [filteredEffects]);
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    effectsByFamily.forEach((list, fam) => { counts[fam] = list.length; });
    return counts;
  }, [effectsByFamily]);
  const sourceCounts = useMemo(() => {
    const counts: Partial<Record<EffectSource, number>> = {};
    for (const e of fullLibrary) {
      const src = effectSource(e);
      counts[src] = (counts[src] ?? 0) + 1;
    }
    return counts;
  }, [fullLibrary]);

  /**
   * Family chip catalog: distinct partTypes present in the library after
   * type-filter (so chips reflect what's actually selectable). Sorted by
   * count desc, then label asc. Counts are computed BEFORE familyFilter
   * so the user can see how many entries each family adds.
   */
  const familyChips = useMemo(() => {
    const counts = new Map<string, number>();
    fullLibrary.forEach((e) => {
      if (typeFilter !== 'all' && e.type !== typeFilter) return;
      const fam = e.partType ?? e.type;
      counts.set(fam, (counts.get(fam) ?? 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([id, count]) => ({ id, count, label: FAMILY_LABEL[id] ?? id }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [fullLibrary, typeFilter]);

  const toggleFamily = useCallback((id: string) => {
    setFamilyFilter((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  const handleVDLSubmit = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter' || !vdlInput.trim()) return;
    const vdl = parseVDL(vdlInput);
    if (!vdl.valid) return;
    const colorStr = vdl.colorNames.map(c => c.charAt(0).toUpperCase() + c.slice(1)).join('/');
    const newItem = {
      id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      effectId: `vdl-${Date.now()}`,
      startTime: currentTime,
      trackIndex: 0,
      position: {
        x: (Math.random() - 0.5) * 16,
        y: vdl.height / 10,
        z: (Math.random() - 0.5) * 8,
      },
      notes: `VDL: ${vdl.caliber}" ${colorStr} ${vdl.typeName} | Stars:${vdl.starCount} Spread:${vdl.spread}°`,
    };
    addTimelineItem(newItem);
    setVdlInput('');
    toast.success(`VDL: ${vdl.caliber}" ${colorStr} ${vdl.typeName}`);
  };

  return (
    <div className="h-full flex flex-col border-r border-border/10" style={{ background: 'hsl(var(--card))' }}>
      {/* Header */}
      <div className="px-3 pt-3 pb-2 border-b border-border/10">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded-md bg-gradient-to-br from-primary/15 to-accent/10 flex items-center justify-center">
              <Sparkles className="w-3 h-3 text-primary" />
            </div>
            <div>
              <h2 className="text-[11px] font-bold text-foreground uppercase tracking-[0.12em] font-display leading-none">Efeitos</h2>
              <p className="text-[8px] text-muted-foreground/40 mt-0.5 font-mono-code">{filteredEffects.length} de {fullLibrary.length} efeitos</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowCreateDialog(true)}
              className="p-1 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              title="Create Effect from VDL"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              onClick={() => fweInputRef.current?.click()}
              className="p-1 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
              title="Import .fwe (FWsim FireworkEffect)"
            >
              <Upload className="w-3 h-3" />
            </button>
            <input
              ref={fweInputRef}
              type="file"
              accept=".fwe,application/xml,text/xml"
              multiple
              className="hidden"
              onChange={(e) => handleFweUpload(e.target.files)}
            />
          </div>
          {/* View toggle — Finale 3D has list/table */}
          <div className="flex gap-0.5 p-0.5 rounded-lg bg-surface-0/50">
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                "p-1 rounded transition-all",
                viewMode === 'list' ? "bg-surface-2 text-foreground" : "text-muted-foreground/30 hover:text-muted-foreground/60"
              )}
              type="button"
              aria-pressed={viewMode === 'list'}
              aria-label="Visualização em lista"
              title="Lista"
            >
              <LayoutGrid className="w-3 h-3" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={cn(
                "p-1 rounded transition-all",
                viewMode === 'table' ? "bg-surface-2 text-foreground" : "text-muted-foreground/30 hover:text-muted-foreground/60"
              )}
              type="button"
              aria-pressed={viewMode === 'table'}
              aria-label="Visualização em tabela"
              title="Tabela"
            >
              <List className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="relative mb-2">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/30" />
          <Input
            ref={searchInputRef}
            placeholder={`Buscar ${fullLibrary.length} efeitos... (C)`}
            value={search}
            onChange={(e) => { setSearch(e.target.value); setOpenCategories(prev => new Set([...prev].filter(key => !key.startsWith('search-closed:')))); }}
            aria-label="Pesquisar efeitos"
            className="h-8 pl-7 pr-8 text-xs bg-surface-0/50 border-border/15 focus:border-primary/30 rounded-lg"
          />
          {search && (
            <button type="button" aria-label="Limpar pesquisa" className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" onClick={() => { setSearch(''); searchInputRef.current?.focus(); }}>×</button>
          )}
        </div>

        <div className="mb-2 flex flex-wrap items-center gap-2">
          <button type="button" aria-pressed={favoritesOnly}
            onClick={() => { setFavoritesOnly(value => !value); setRecentOnly(false); setOpenCategories(prev => new Set([...prev].filter(key => !key.startsWith('search-closed:')))); }}
            className={cn('rounded-md px-2 py-1 text-xs border border-border/30', favoritesOnly ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground')}>
            ★ Favoritos ({favoriteCount})
          </button>
          <button type="button" aria-pressed={recentOnly}
            onClick={() => { setRecentOnly(value => !value); setFavoritesOnly(false); setOpenCategories(prev => new Set([...prev].filter(key => !key.startsWith('search-closed:')))); }}
            className={cn('rounded-md px-2 py-1 text-xs border border-border/30', recentOnly ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground')}>
            Recentes ({recentCount})
          </button>
          {selectedCatalogEffect && (
            <button type="button" aria-pressed={favorites.has(selectedCatalogEffect.id)}
              title={selectedCatalogEffect.name}
              aria-label={favorites.has(selectedCatalogEffect.id) ? 'Remover efeito selecionado dos favoritos' : 'Favoritar efeito selecionado'}
              onClick={() => toggleFavorite(selectedCatalogEffect.id)}
              className="min-w-0 truncate rounded-md px-2 py-1 text-xs text-muted-foreground hover:text-foreground">
              {favorites.has(selectedCatalogEffect.id) ? '★ Remover selecionado' : '☆ Favoritar selecionado'}
            </button>
          )}
        </div>
        {/* Type filter chips */}
        <div className="flex gap-0.5 p-0.5 rounded-lg bg-surface-0/50">
          {FILTER_CHIPS.map(f => {
            const FIcon = f.icon;
            const isActive = typeFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={isActive}
                aria-label={f.label}
                onClick={() => { setTypeFilter(f.key); setFamilyFilter(new Set()); }}
                className={cn(
                  "flex-1 py-1 rounded-md text-[8px] font-semibold uppercase transition-all flex items-center justify-center gap-0.5",
                  isActive
                    ? "bg-surface-2 text-foreground shadow-sm"
                    : "text-muted-foreground/40 hover:text-muted-foreground/70"
                )}
              >
                <FIcon className="w-2.5 h-2.5" />
                <span className="hidden xl:inline">{f.label}</span>
              </button>
            );
          })}
        </div>

        {/* Source library filter — where each effect came from */}
        <div className="mt-1.5 flex items-center gap-1 overflow-x-auto scrollbar-none" role="radiogroup" aria-label="Biblioteca de origem">
          <span className="text-[8px] font-semibold uppercase tracking-wider text-muted-foreground/40 shrink-0">Origem</span>
          {(['all', ...SOURCES] as const).filter(src => src === 'all' || (sourceCounts[src] ?? 0) > 0).map(src => (
            <button
              key={src}
              type="button"
              role="radio"
              aria-checked={sourceFilter === src}
              onClick={() => setSourceFilter(src)}
              className={cn(
                'shrink-0 px-1.5 py-0.5 rounded-md text-[8px] font-semibold transition-colors',
                sourceFilter === src ? 'bg-surface-2 text-foreground' : 'text-muted-foreground/50 hover:text-muted-foreground',
              )}
            >
              {src === 'all' ? 'Todas' : src}
              {src !== 'all' && <span className="ml-0.5 font-mono-code opacity-60">{sourceCounts[src]}</span>}
            </button>
          ))}
        </div>

        {/* Family filter chips (partType) — multi-select, derived from data */}
        {familyChips.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1">
            <span className="text-[8px] font-semibold uppercase tracking-wider text-muted-foreground/40 shrink-0">
              Família
            </span>
            <div className="flex-1 overflow-x-auto scrollbar-thin">
              <div className="flex gap-1 pb-0.5">
                {familyFilter.size > 0 && (
                  <button
                    onClick={() => setFamilyFilter(new Set())}
                    className="px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider bg-destructive/15 text-destructive hover:bg-destructive/25 transition-colors shrink-0"
                    title="Clear family filter"
                  >
                    × {familyFilter.size}
                  </button>
                )}
                {familyChips.map((f) => {
                  const isActive = familyFilter.has(f.id);
                  const famIcons = familyIconsForPart(f.id);
                  return (
                    <button
                      key={f.id}
                      onClick={() => toggleFamily(f.id)}
                      className={cn(
                        "px-1.5 py-0.5 rounded text-[8px] font-semibold uppercase tracking-wider transition-all whitespace-nowrap shrink-0 flex items-center gap-1",
                        isActive
                          ? "bg-primary/20 text-primary ring-1 ring-primary/30"
                          : "bg-surface-0/50 text-muted-foreground/60 hover:text-foreground hover:bg-surface-2/60"
                      )}
                      title={`${f.label} (${f.count})`}
                    >
                      {famIcons && (
                        <img
                          src={famIcons.solid}
                          alt=""
                          aria-hidden
                          className={cn(
                            "w-3 h-3 shrink-0 transition-opacity",
                            isActive ? "opacity-100" : "opacity-60"
                          )}
                        />
                      )}
                      <span>{f.label}</span>
                      <span className="font-mono-code text-[7px] opacity-60 tabular-nums">{f.count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {(recentOnly || favoritesOnly || search.trim() || typeFilter !== 'all' || sourceFilter !== 'all' || familyFilter.size > 0) && (
        <div className="flex items-center justify-between px-3 py-1 border-b border-border/10 text-xs">
          <span className="text-muted-foreground" role="status">{filteredEffects.length} resultados</span>
          <button type="button" className="text-primary hover:underline" onClick={() => { setRecentOnly(false); setFavoritesOnly(false); setSearch(''); setTypeFilter('all'); setSourceFilter('all'); setFamilyFilter(new Set()); }}>Limpar filtros</button>
        </div>
      )}
      {/* Content */}
      <ScrollArea className="flex-1">
        {filteredEffects.length === 0 ? (
          <div className="p-4 text-sm text-muted-foreground text-center" role="status">Nenhum efeito encontrado. Revise a pesquisa ou limpe os filtros.</div>
        ) : recentOnly && viewMode === 'list' ? (
          <div className="py-1 px-1">
            <div className="flex items-center justify-between px-2 py-1 text-xs text-muted-foreground">
              <span>Últimos selecionados</span>
              <button type="button" className="hover:text-foreground" onClick={() => setRecentIds([])}>Limpar histórico</button>
            </div>
            {[...filteredEffects].sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id)).map(effect => <EffectCard key={effect.id} effect={effect} />)}
          </div>
        ) : viewMode === 'table' ? (
          /* ─── Finale 3D Table View ─── */
          <EffectTableView effects={recentOnly ? [...filteredEffects].sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id)) : filteredEffects} />
        ) : (
          /* ─── Card/List View (default) ─── */
          <div className="py-1 px-1">
            {CATEGORIES.map(({ key, label, icon: Icon, accent }) => {
              const isOpen = (search.trim() || favoritesOnly || recentOnly) ? !openCategories.has(`search-closed:${key}`) : openCategories.has(key);
              const count = categoryCounts[key] || 0;
              if (count === 0) return null;
              const effects = effectsByFamily.get(key) ?? [];

              return (
                <div key={key} className="mb-0.5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleCategory((search.trim() || favoritesOnly || recentOnly) ? `search-closed:${key}` : key)}
                    className={cn(
                      "w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all",
                      isOpen ? "text-foreground bg-surface-1/30" : "text-muted-foreground hover:text-foreground hover:bg-surface-1/20"
                    )}
                  >
                    <div className="w-1.5 h-1.5 rounded-full transition-transform" style={{ backgroundColor: accent, transform: isOpen ? 'scale(1.3)' : 'scale(1)' }} />
                    {isOpen ? <ChevronDown className="w-3 h-3 text-muted-foreground/30" /> : <ChevronRight className="w-3 h-3 text-muted-foreground/20" />}
                    <span className="uppercase tracking-wider text-[10px] flex-1 text-left font-display">{label}</span>
                    <span className="text-[9px] font-mono-code text-muted-foreground/30 tabular-nums">{count}</span>
                  </button>
                  {isOpen && (
                    <div className="pl-1 pr-0.5 pb-1 space-y-[1px] mt-0.5">
                      {effects.map((effect) => (
                        <EffectCard key={effect.id} effect={effect} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>

      {/* Cake Builder */}
      <div className="px-3 py-2 border-t border-border/10">
        <CakeBuilder />
      </div>

      {/* VDL Quick Add */}
      <div className="px-3 py-2 border-t border-border/10">
        <div className="flex items-center gap-1.5 mb-1.5">
          <Wand2 className="h-3 w-3 text-primary/50" />
          <span className="text-[8px] font-semibold text-muted-foreground/50 uppercase tracking-[0.12em] font-display">VDL Quick Add</span>
        </div>
        <Input
          placeholder='e.g. 4in Red Peony'
          value={vdlInput}
          onChange={(e) => setVdlInput(e.target.value)}
          onKeyDown={handleVDLSubmit}
          className="h-6 text-[11px] bg-surface-0/50 border-border/15 font-mono-code rounded-lg"
        />
        {vdlInput && (
          <p className={cn("text-[9px] mt-1", parseVDL(vdlInput).valid ? "text-primary" : "text-muted-foreground/30")}>
            {parseVDL(vdlInput).valid
              ? `${parseVDL(vdlInput).typeName} · ${parseVDL(vdlInput).caliber}" · ${parseVDL(vdlInput).duration}s — ⏎`
              : 'Keep typing...'}
          </p>
        )}
      </div>

      {/* Create Effect from VDL Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm">Create Effect from VDL</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Type a VDL description to auto-generate an effect with full simulation parameters.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              placeholder='e.g. 6in Red w/ Gold Glitter Willow'
              value={createVdl}
              onChange={e => setCreateVdl(e.target.value)}
              className="h-9 text-sm font-mono-code"
              autoFocus
            />
            {createVdl && parseVDL(createVdl).valid && (() => {
              const v = parseVDL(createVdl);
              return (
                <div className="rounded-lg bg-surface-0 border border-border/20 p-3 space-y-1 text-xs">
                  <div className="flex justify-between"><span className="text-muted-foreground">Type</span><span className="font-semibold">{v.typeName}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Caliber</span><span className="font-mono-code">{v.caliber}"</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Height</span><span className="font-mono-code">{v.height}m</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Duration</span><span className="font-mono-code">{v.duration}s</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Stars</span><span className="font-mono-code">{v.starCount}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Colors</span><span>{v.colorNames.join(', ')}</span></div>
                  {v.trailType && v.trailType !== 'none' && <div className="flex justify-between"><span className="text-muted-foreground">Trail</span><span>{v.trailType}</span></div>}
                  {v.hasPistil && <div className="flex justify-between"><span className="text-muted-foreground">Pistil</span><span>Yes</span></div>}
                </div>
              );
            })()}
            <Button
              disabled={!createVdl || !parseVDL(createVdl).valid}
              onClick={() => {
                const v = parseVDL(createVdl);
                if (!v.valid) return;
                const colorStr = v.colorNames.map(c => c.charAt(0).toUpperCase() + c.slice(1)).join('/');
                addTimelineItem({
                  id: `tl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  effectId: `vdl-${Date.now()}`,
                  startTime: currentTime,
                  trackIndex: 0,
                  position: { x: 0, y: v.height / 10, z: 0 },
                  notes: `VDL: ${v.caliber}" ${colorStr} ${v.typeName}`,
                });
                toast.success(`Created: ${v.caliber}" ${colorStr} ${v.typeName}`);
                setCreateVdl('');
                setShowCreateDialog(false);
              }}
              className="w-full"
              size="sm"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Create & Add to Timeline
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
