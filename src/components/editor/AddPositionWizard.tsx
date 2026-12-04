/**
 * AddPositionWizard — Guided 4-step bottom sheet for creating positions
 * Inspired by Finale 3D workflow: Type → Place → Angles → Effect
 */
import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { effectFamily, type EffectFamily } from '@/data/effectTaxonomy';
import { X, MapPin, Plane, Sparkles, ChevronRight, ChevronLeft, Target, Undo2, Crosshair, Flame } from 'lucide-react';
import { toast } from 'sonner';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';
import { haptics } from '@/lib/haptics';
import { useProjectStore } from '@/store/useProjectStore';
import { EFFECT_LIBRARY } from '@/data/effectLibrary';
import { findEffectById } from '@/data/effectsLibraries/resolveEffect';
import { useUndoStore } from '@/store/useUndoStore';
import AngleQuickEditor from './AngleQuickEditor';
import { milestoneAt, nextCombo, progressToNextMilestone, type PlacementMilestone } from '@/lib/placementProgress';
import { placementCameraView, showCameraView, type CameraView } from '@/lib/placementRaycast';

function setViewportView(view: CameraView) {
  window.dispatchEvent(new CustomEvent('viewport-set-view', { detail: view }));
}

type WizardStep = 1 | 2 | 3 | 4;
type PositionType = 'pyro' | 'drone-pad';

interface AddPositionWizardProps {
  open: boolean;
  onClose: () => void;
}

// Pyro families only: the wizard places pyro positions (drones/SFX tabs were always empty).
const CATEGORIES: { key: 'all' | EffectFamily; label: string }[] = [
  { key: 'all', label: 'Todos' },
  { key: 'bombas', label: 'Bombas' },
  { key: 'baterias', label: 'Cakes' },
  { key: 'velas', label: 'Velas' },
  { key: 'minas', label: 'Minas' },
  { key: 'cometas', label: 'Cometas' },
  { key: 'cascatas', label: 'Cascatas' },
  { key: 'girandolas', label: 'Girândolas' },
];

export default function AddPositionWizard({ open, onClose }: AddPositionWizardProps) {
  const [usingExisting, setUsingExisting] = useState(false);
  const [step, setStep] = useState<WizardStep>(1);
  const [posType, setPosType] = useState<PositionType>('pyro');
  const [placedIds, setPlacedIds] = useState<string[]>([]);
  const [heading, setHeading] = useState(0);
  const [pitch, setPitch] = useState(85);
  const [roll, setRoll] = useState(0);
  const [visibleCount, setVisibleCount] = useState(30);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const setEditorMode = useProjectStore(s => s.setEditorMode);
  const selectedIds = useProjectStore(s => s.selectedPositionIds);
  // Gamified placement feedback
  const [combo, setCombo] = useState(0);
  const lastPlacedAtRef = useRef<number | null>(null);
  const comboRef = useRef(0);
  const placedCountRef = useRef(0);
  const [celebration, setCelebration] = useState<PlacementMilestone | null>(null);
  const [placeHint, setPlaceHint] = useState<string | null>(null);
  const [popKey, setPopKey] = useState(0);

  // Listen for position-placed events from GroundClickPlane
  useEffect(() => {
    if (!open || step !== 2) return;
    const onPlaced = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail?.id) return;
      const count = placedCountRef.current + 1;
      placedCountRef.current = count;
      const now = Date.now();
      comboRef.current = nextCombo(comboRef.current, lastPlacedAtRef.current, now);
      lastPlacedAtRef.current = now;
      const milestone = milestoneAt(count);
      if (milestone) {
        setCelebration(milestone);
        haptics.success();
      } else {
        haptics.tap();
      }
      setPlacedIds(prev => [...prev, detail.id]);
      setCombo(comboRef.current);
      setPopKey(k => k + 1);
      setPlaceHint(detail.clamped ? 'Ponto muito distante — posição trazida para o limite de alcance. Toque mais perto para mais precisão.' : null);
    };
    const onMissed = () => {
      haptics.toggle();
      setPlaceHint('Toque no chão (área verde) ou use “Na mira”.');
    };
    window.addEventListener('position-placed', onPlaced);
    window.addEventListener('position-place-missed', onMissed);
    return () => {
      window.removeEventListener('position-placed', onPlaced);
      window.removeEventListener('position-place-missed', onMissed);
    };
  }, [open, step]);

  useEffect(() => { placedCountRef.current = placedIds.length; }, [placedIds]);

  // Milestone banner auto-hides
  useEffect(() => {
    if (!celebration) return;
    const t = setTimeout(() => setCelebration(null), 1800);
    return () => clearTimeout(t);
  }, [celebration]);

  // Let floating chrome (Joi avatar) step aside while the wizard owns the bottom of the screen
  useEffect(() => {
    if (!open) return;
    document.body.dataset.fxkFocusFlow = 'placement';
    return () => { delete document.body.dataset.fxkFocusFlow; };
  }, [open]);

  // Activate add mode when on step 2. The camera glides to an elevated view so
  // the ground fills the screen, then back to a show view that frames the
  // bursts in the sky once placement ends.
  useEffect(() => {
    if (open && step === 2) {
      setEditorMode(posType === 'pyro' ? 'add-pyro' : 'add-drone');
      setViewportView(placementCameraView(useProjectStore.getState().positions ?? []));
      return () => {
        setEditorMode('select');
        setViewportView(showCameraView(useProjectStore.getState().positions ?? []));
      };
    }
  }, [open, step, posType, setEditorMode]);

  // Reset on close
  useEffect(() => {
    if (!open) {
      setStep(1);
      setUsingExisting(false);
      setPlacedIds([]);
      setHeading(0);
      setPitch(85);
      setRoll(0);
      setSelectedCategory('all');
      setVisibleCount(30);
      setCombo(0);
      comboRef.current = 0;
      lastPlacedAtRef.current = null;
      setCelebration(null);
      setPlaceHint(null);
    }
  }, [open]);

  const handleUndoLast = useCallback(() => {
    const last = placedIds[placedIds.length - 1];
    if (!last || usingExisting) return;
    haptics.tap();
    useProjectStore.getState().removePosition(last);
    setPlacedIds(prev => prev.slice(0, -1));
    setCombo(0);
    comboRef.current = 0;
    setCelebration(null);
    setPlaceHint(null);
  }, [placedIds, usingExisting]);

  const handlePlaceAtCenter = useCallback(() => {
    window.dispatchEvent(new Event('position-place-center'));
  }, []);

  const handleClose = useCallback(() => {
    setEditorMode('select');
    onClose();
  }, [setEditorMode, onClose]);

  const handleAngleChange = useCallback((h: number, p: number, r: number) => {
    setHeading(h);
    setPitch(p);
    setRoll(r);
  }, []);

  // Apply angles to all placed positions
  const applyAngles = useCallback(() => {
    const store = useProjectStore.getState();
    placedIds.forEach(id => {
      store.updatePosition(id, { heading, pitch, roll });
    });
  }, [placedIds, heading, pitch, roll]);

  // Apply effect to placed positions
  const handleSelectEffect = useCallback((effectId: string) => {
    haptics.success();
    const store = useProjectStore.getState();
    useUndoStore.getState().checkpoint();
    placedIds.forEach((posId, i) => {
      const pos = store.positions.find(p => p.id === posId);
      store.addTimelineItem({
        id: `tl-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
        effectId,
        positionId: posId,
        startTime: store.currentTime + i * 0.2,
        trackIndex: 0,
        position: { x: pos?.x ?? 0, y: pos?.y ?? 0, z: pos?.z ?? 0 },
      });
    });
    const effectName = findEffectById(effectId)?.name ?? 'efeito';
    // Done placing: clear the selection so the gizmo and alignment bar don't cover the show.
    store.selectPosition(null);
    const firstCueAt = store.currentTime;
    toast.success(`🎆 ${placedIds.length} ${placedIds.length === 1 ? 'posição pronta' : 'posições prontas'} com ${effectName}`, {
      description: 'Veja o resultado no céu 3D',
      duration: 8000,
      action: {
        label: '▶ Assistir',
        onClick: () => {
          const s = useProjectStore.getState();
          s.setCurrentTime(Math.max(0, firstCueAt - 0.5));
          s.setPlaying(true);
        },
      },
    });
    handleClose();
  }, [placedIds, handleClose]);

  const filteredEffects = useMemo(() => {
    const effects = EFFECT_LIBRARY.filter(e => e.type === 'firework');
    if (selectedCategory === 'all') return effects;
    return effects.filter(e => effectFamily(e) === selectedCategory);
  }, [selectedCategory]);

  const handleNext = useCallback(() => {
    if (step === 3) applyAngles();
    if (step < 4) {
      haptics.tap();
      setStep((step + 1) as WizardStep);
    }
  }, [step, applyAngles]);

  const handlePrev = useCallback(() => {
    if (step > 1) {
      haptics.tap();
      if (usingExisting && step === 3) {
        setPlacedIds([]);
        setUsingExisting(false);
        setStep(1);
      } else {
        setStep((step - 1) as WizardStep);
      }
    }
  }, [step, usingExisting]);

  if (!open) return null;

  const isPlacing = step === 2;
  const { next: nextMilestone, ratio: milestoneRatio } = progressToNextMilestone(placedIds.length);

  // Portal to <body>: when hosted inside the desktop viewport, `fixed` would be
  // trapped by the container's stacking context and clipped behind the timeline.
  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col justify-end pointer-events-none">
      {/* Backdrop */}
      {step !== 2 && <div className="absolute inset-0 bg-black/40 pointer-events-auto" onClick={handleClose} />}

      {/* Bottom sheet */}
      <div
        role="dialog"
        aria-label="Adicionar posição"
        className="relative pointer-events-auto mx-2 mb-[72px] md:mx-auto md:w-[440px] md:mb-6 rounded-t-[24px] rounded-b-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom duration-300"
        style={{
          background: 'rgba(10, 12, 18, 0.97)',
          backdropFilter: 'blur(48px) saturate(1.6)',
          WebkitBackdropFilter: 'blur(48px) saturate(1.6)',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          borderLeft: '1px solid rgba(255, 255, 255, 0.04)',
          borderRight: '1px solid rgba(255, 255, 255, 0.04)',
          boxShadow: '0 -8px 40px rgba(0, 0, 0, 0.6)',
          maxHeight: isPlacing ? '34dvh' : '70dvh',
        }}
      >
        {/* Header (fixed) */}
        <div className={cn("shrink-0 flex items-center justify-between px-4", isPlacing ? "pt-2 pb-1" : "pt-3 pb-2")}>
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-primary" />
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-foreground/80">
              {step === 1 && 'Tipo'}
              {step === 2 && (posType === 'pyro' ? 'Posicionar Pyro' : 'Posicionar Drone Pad')}
              {step === 3 && 'Ângulos HPR'}
              {step === 4 && 'Efeito'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {/* Step indicator */}
            <div className="flex gap-1">
              {[1, 2, 3, 4].map(s => (
                <div
                  key={s}
                  className="rounded-full transition-all duration-300"
                  style={{
                    width: s === step ? 16 : 6,
                    height: 6,
                    background: s === step ? 'hsl(var(--primary))' : s < step ? 'hsl(var(--primary) / 0.4)' : 'hsl(var(--muted-foreground) / 0.2)',
                  }}
                />
              ))}
            </div>
            <button onClick={handleClose} aria-label="Fechar wizard" className="w-7 h-7 flex items-center justify-center rounded-full active:scale-90 transition-transform" style={{ background: 'rgba(255,255,255,0.08)' }}>
              <X className="w-3.5 h-3.5 text-muted-foreground" />
            </button>
          </div>
        </div>

        {/* Content: the only part that scrolls, so the footer always stays on screen */}
        <div className={cn("flex-1 min-h-0 px-4 overflow-y-auto overscroll-contain", isPlacing ? "pb-1" : "pb-3")}>
          {/* Step 1: Type selection */}
          {step === 1 && (
            <div className="space-y-2 py-2">
              {[
                { type: 'pyro' as const, icon: MapPin, label: 'Nova Posição Pyro', desc: 'Morteiro, cake, mina, cascata' },
                { type: 'drone-pad' as const, icon: Plane, label: 'Novo Drone Pad', desc: 'Pad de lançamento para drones' },
              ].map(({ type, icon: Icon, label, desc }) => (
                <button
                  key={type}
                  onClick={() => { haptics.select(); setPosType(type); setStep(2); }}
                  className={cn(
                    "w-full flex items-center gap-3 p-3 rounded-xl border transition-all active:scale-[0.98]",
                    posType === type ? "border-primary/30 bg-primary/5" : "border-border/50 bg-surface-1/50"
                  )}
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'hsl(var(--primary) / 0.1)' }}>
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <div className="text-left">
                    <div className="text-sm font-semibold text-foreground">{label}</div>
                    <div className="text-[10px] text-muted-foreground">{desc}</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground/40 ml-auto" />
                </button>
              ))}

              {/* Add effect to existing */}
              {selectedIds.length > 0 && (
                <button
                  onClick={() => { haptics.select(); setUsingExisting(true); setPlacedIds([...selectedIds]); setStep(3); }}
                  className="w-full flex items-center gap-3 p-3 rounded-xl border border-accent/20 bg-accent/5 transition-all active:scale-[0.98]"
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'hsl(var(--accent) / 0.1)' }}>
                    <Sparkles className="w-5 h-5 text-accent" />
                  </div>
                  <div className="text-left">
                    <div className="text-sm font-semibold text-foreground">Efeito em Existente</div>
                    <div className="text-[10px] text-muted-foreground">{selectedIds.length} posições selecionadas</div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground/40 ml-auto" />
                </button>
              )}
            </div>
          )}

          {/* Step 2: Tap to place — compact so the 3D scene stays visible */}
          {step === 2 && (
            <div className="py-1 space-y-2">
              <div className="flex items-center gap-3">
                <div
                  key={popKey}
                  className={cn(
                    "relative w-12 h-12 shrink-0 rounded-2xl flex flex-col items-center justify-center",
                    placedIds.length > 0 ? "animate-in zoom-in-50 duration-200" : "fab-glow-pulse"
                  )}
                  style={{ background: 'hsl(var(--primary) / 0.15)', border: '1px solid hsl(var(--primary) / 0.25)' }}
                >
                  {placedIds.length === 0
                    ? <Target className="w-6 h-6 text-primary" />
                    : <span className="text-lg font-black text-primary tabular-nums leading-none">{placedIds.length}</span>}
                  {combo >= 3 && (
                    <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full text-[8px] font-black text-primary-foreground bg-primary flex items-center gap-0.5 shadow-lg">
                      <Flame className="w-2.5 h-2.5" />x{combo}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  {celebration ? (
                    <p className="text-sm font-bold text-primary animate-in fade-in slide-in-from-bottom-1 duration-200" role="status">
                      {celebration.emoji} {celebration.title}
                    </p>
                  ) : (
                    <p className="text-sm font-semibold text-foreground leading-tight">
                      {placedIds.length === 0
                        ? 'Toque no chão para posicionar'
                        : `${placedIds.length} ${placedIds.length === 1 ? 'posição criada' : 'posições criadas'}`}
                    </p>
                  )}
                  <p className="text-[10px] text-muted-foreground leading-snug mt-0.5">
                    {placeHint ?? (placedIds.length === 0
                      ? 'Cada toque cria uma posição · arraste para girar a câmera'
                      : 'Continue tocando para adicionar mais')}
                  </p>
                  {nextMilestone && (
                    <div className="mt-1.5 flex items-center gap-2" aria-label={`Próxima meta: ${nextMilestone.count} posições`}>
                      <div className="h-1 flex-1 rounded-full bg-muted/40 overflow-hidden">
                        <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${Math.round(milestoneRatio * 100)}%` }} />
                      </div>
                      <span className="text-[9px] font-mono text-muted-foreground tabular-nums">{placedIds.length}/{nextMilestone.count} {nextMilestone.emoji}</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handlePlaceAtCenter}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] font-bold text-primary border border-primary/30 bg-primary/10 active:scale-95 transition-transform"
                >
                  <Crosshair className="w-3.5 h-3.5" /> Na mira
                </button>
                <button
                  onClick={handleUndoLast}
                  disabled={placedIds.length === 0}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-[11px] font-semibold text-muted-foreground border border-border/40 active:scale-95 transition-transform disabled:opacity-30"
                >
                  <Undo2 className="w-3.5 h-3.5" /> Desfazer última
                </button>
              </div>
            </div>
          )}

          {/* Step 3: Angles HPR */}
          {step === 3 && (
            <div className="py-2">
              <AngleQuickEditor
                heading={heading}
                pitch={pitch}
                roll={roll}
                onChange={handleAngleChange}
              />
            </div>
          )}

          {/* Step 4: Effect selection */}
          {step === 4 && (
            <div className="space-y-3 py-1">
              {/* Category tabs */}
              <div className="flex gap-1 overflow-x-auto no-scrollbar pb-1">
                {CATEGORIES.map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => { haptics.tap(); setSelectedCategory(key); setVisibleCount(30); }}
                    className={cn(
                      "shrink-0 px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all active:scale-95",
                      selectedCategory === key
                        ? "bg-primary/15 text-primary border border-primary/20"
                        : "text-muted-foreground/50 border border-transparent"
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Effects grid */}
              <div className="grid grid-cols-3 gap-1.5 max-h-[35vh] overflow-y-auto no-scrollbar">
                {filteredEffects.slice(0, visibleCount).map(effect => (
                  <button
                    key={effect.id}
                    onClick={() => handleSelectEffect(effect.id)}
                    className="flex flex-col items-center gap-1 p-2 rounded-xl border border-border/30 transition-all active:scale-95 hover:border-primary/30"
                    style={{ background: 'hsl(var(--surface-1))' }}
                  >
                    <div
                      className="w-6 h-6 rounded-full"
                      style={{ background: effect.color, boxShadow: `0 0 8px ${effect.color}40` }}
                    />
                    <span className="text-[8px] font-semibold text-foreground/70 text-center leading-tight line-clamp-2">
                      {effect.name}
                    </span>
                  </button>
                ))}
              </div>

              {visibleCount < filteredEffects.length && (
                <button type="button" className="w-full py-3 text-sm text-primary"
                  onClick={() => setVisibleCount(count => count + 30)}>
                  Mostrar mais efeitos ({filteredEffects.length - visibleCount} restantes)
                </button>
              )}

              {/* Skip effect */}
              <button
                onClick={handleClose}
                className="w-full py-2 text-center text-[10px] font-bold uppercase tracking-wider text-muted-foreground/50 active:scale-95 transition-transform"
              >
                Sem efeito — criar vazia
              </button>
            </div>
          )}
        </div>

        {/* Footer navigation (fixed) */}
        <div className={cn("shrink-0 flex items-center justify-between px-4 border-t border-border/20", isPlacing ? "py-1.5" : "py-2")}>
          <button
            onClick={step === 1 ? handleClose : handlePrev}
            className="flex items-center gap-1 px-3 py-2 rounded-xl text-[11px] font-semibold text-muted-foreground active:scale-95 transition-transform"
          >
            <ChevronLeft className="w-4 h-4" />
            {step === 1 ? 'Cancelar' : 'Voltar'}
          </button>

          {step < 4 && (
            <button
              onClick={handleNext}
              aria-label={step === 3 ? 'Confirmar' : 'Próximo'}
              disabled={step === 2 && placedIds.length === 0}
              className={cn(
                "flex items-center gap-1 px-4 py-2 rounded-xl text-[11px] font-bold transition-all active:scale-95",
                step === 2 && placedIds.length === 0
                  ? "text-muted-foreground/30 bg-muted/30"
                  : "text-primary-foreground bg-primary shadow-lg"
              )}
              style={step === 2 && placedIds.length === 0 ? undefined : { boxShadow: '0 4px 16px hsl(var(--primary) / 0.3)' }}
            >
              {step === 3 ? 'Confirmar' : step === 2 && placedIds.length > 0 ? `Próximo · ${placedIds.length}` : 'Próximo'}
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {step === 3 && (
            <button
              onClick={() => { setStep(4); }}
              className="px-3 py-2 rounded-xl text-[10px] font-bold text-muted-foreground/50 active:scale-95 transition-transform"
            >
              Pular →
            </button>
          )}
        </div>
      </div>
    </div>
  , document.body);
}
