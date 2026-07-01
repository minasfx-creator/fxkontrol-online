/**
 * useFormationTransformStore — Canonical rotation/mirror state for drone formations
 * Consumed by RotationDock (UI) and formation renderers/exporters.
 * Persist to localStorage so the operator's last transform survives reload.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type BaselineAlign = 'center' | 'baseline' | 'bottom' | 'top';

export interface FormationTransformState {
  heading: number;   // Yaw around Y, degrees (0 = stage-forward)
  pitch: number;     // Tilt around X, degrees
  roll: number;      // Roll around Z, degrees
  kerning: number;   // em multiplier for text formations (0.6..1.8)
  letterSpacing: number; // px tracking
  baseline: BaselineAlign;
  baselineOffset: number; // meters
  mirrorH: boolean;
  mirrorV: boolean;
  setHeading: (v: number) => void;
  setPitch: (v: number) => void;
  setRoll: (v: number) => void;
  setKerning: (v: number) => void;
  setLetterSpacing: (v: number) => void;
  setBaseline: (v: BaselineAlign) => void;
  setBaselineOffset: (v: number) => void;
  toggleMirrorH: () => void;
  toggleMirrorV: () => void;
  applyPreset: (id: PresetId) => void;
  reset: () => void;
}

export type PresetId = 'audience' | 'stage' | 'top-down' | 'stage-left' | 'stage-right' | 'reset';

const DEFAULTS = {
  heading: 180, pitch: 0, roll: 0,
  kerning: 1.0, letterSpacing: 0,
  baseline: 'center' as BaselineAlign, baselineOffset: 0,
  mirrorH: false, mirrorV: false,
};

const PRESETS: Record<PresetId, Partial<typeof DEFAULTS>> = {
  audience:     { heading: 180, pitch: 0, roll: 0, mirrorH: false, mirrorV: false },
  stage:        { heading: 0,   pitch: 0, roll: 0 },
  'top-down':   { heading: 180, pitch: 90, roll: 0 },
  'stage-left': { heading: 90,  pitch: 0, roll: 0 },
  'stage-right':{ heading: 270, pitch: 0, roll: 0 },
  reset:        { ...DEFAULTS },
};

export const useFormationTransformStore = create<FormationTransformState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      setHeading: (heading) => set({ heading }),
      setPitch: (pitch) => set({ pitch }),
      setRoll: (roll) => set({ roll }),
      setKerning: (kerning) => set({ kerning }),
      setLetterSpacing: (letterSpacing) => set({ letterSpacing }),
      setBaseline: (baseline) => set({ baseline }),
      setBaselineOffset: (baselineOffset) => set({ baselineOffset }),
      toggleMirrorH: () => set((s) => ({ mirrorH: !s.mirrorH })),
      toggleMirrorV: () => set((s) => ({ mirrorV: !s.mirrorV })),
      applyPreset: (id) => set((s) => ({ ...s, ...PRESETS[id] })),
      reset: () => set({ ...DEFAULTS }),
    }),
    { name: 'fxk.formation.transform.v1' }
  )
);

export const FORMATION_PRESETS: { id: PresetId; label: string; hint: string }[] = [
  { id: 'audience',    label: 'Audiência',   hint: '180° · leitura correta pela plateia' },
  { id: 'stage',       label: 'Palco',       hint: '0° · leitura pelo backstage' },
  { id: 'top-down',    label: 'Topo',        hint: '90° pitch · vista aérea' },
  { id: 'stage-left',  label: 'Ala Esq.',    hint: '90° · ala esquerda' },
  { id: 'stage-right', label: 'Ala Dir.',    hint: '270° · ala direita' },
  { id: 'reset',       label: 'Reset',       hint: 'Volta ao padrão' },
];
