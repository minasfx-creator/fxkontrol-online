import type { BurstPattern } from '@/lib/pyroPhysics';

export const BURST_LAB_STORAGE_KEY = 'fxk.burstLab.calibration.v2';
export const BURST_LAB_MARKERS = [0.25, 0.5, 0.75, 1] as const;
export const BURST_LAB_CALIBERS = [3, 4, 5, 6, 8] as const;

export type BurstLabPresetId = 'finale-reference' | 'field-realistic';

export interface BurstVisualCalibration {
  hdrMultiplier: number;
  particleSizeMultiplier: number;
  flashMultiplier: number;
  smokeOpacityMultiplier: number;
  afterglowMultiplier: number;
  dragMultiplier: number;
  lifetimeMultiplier: number;
}

export interface BurstLabPreset {
  id: BurstLabPresetId;
  label: string;
  description: string;
  calibration: BurstVisualCalibration;
}

export const BURST_LAB_PRESETS: Record<BurstLabPresetId, BurstLabPreset> = {
  'finale-reference': {
    id: 'finale-reference',
    label: 'Finale Reference',
    description: 'Silhueta limpa, leitura clara e brilho de referência.',
    calibration: {
      hdrMultiplier: 1.12,
      particleSizeMultiplier: 1.08,
      flashMultiplier: 1.08,
      smokeOpacityMultiplier: 0.55,
      afterglowMultiplier: 0.82,
      dragMultiplier: 0.9,
      lifetimeMultiplier: 1,
    },
  },
  'field-realistic': {
    id: 'field-realistic',
    label: 'Field Realistic',
    description: 'Arrasto, fumaça e dissipação mais próximos da observação em campo.',
    calibration: {
      hdrMultiplier: 0.92,
      particleSizeMultiplier: 0.9,
      flashMultiplier: 0.82,
      smokeOpacityMultiplier: 1.35,
      afterglowMultiplier: 1.18,
      dragMultiplier: 1.14,
      lifetimeMultiplier: 1.06,
    },
  },
};

export interface BurstLabSettings {
  effect?: 'shell' | 'comet';
  cometAppearance?: 'compact' | 'glitter' | 'crackling' | 'color-changing';
  caliber: number;
  pattern: BurstPattern;
  leftPreset: BurstLabPresetId;
  rightPreset: BurstLabPresetId;
}

export const DEFAULT_BURST_LAB_SETTINGS: BurstLabSettings = {
  caliber: 6,
  pattern: 'peony',
  leftPreset: 'finale-reference',
  rightPreset: 'field-realistic',
};

function isPresetId(value: unknown): value is BurstLabPresetId {
  return value === 'finale-reference' || value === 'field-realistic';
}

export function normalizeBurstLabSettings(value: unknown): BurstLabSettings {
  if (!value || typeof value !== 'object') return DEFAULT_BURST_LAB_SETTINGS;
  const candidate = value as Partial<BurstLabSettings>;
  const caliber = BURST_LAB_CALIBERS.includes(candidate.caliber as typeof BURST_LAB_CALIBERS[number])
    ? Number(candidate.caliber)
    : DEFAULT_BURST_LAB_SETTINGS.caliber;
  const pattern = typeof candidate.pattern === 'string'
    ? candidate.pattern as BurstPattern
    : DEFAULT_BURST_LAB_SETTINGS.pattern;
  return {
    ...(candidate.effect === 'comet' || candidate.effect === 'shell' ? { effect: candidate.effect } : {}),
    ...(candidate.cometAppearance && ['compact', 'glitter', 'crackling', 'color-changing'].includes(candidate.cometAppearance) ? { cometAppearance: candidate.cometAppearance } : {}),
    caliber,
    pattern,
    leftPreset: isPresetId(candidate.leftPreset) ? candidate.leftPreset : DEFAULT_BURST_LAB_SETTINGS.leftPreset,
    rightPreset: isPresetId(candidate.rightPreset) ? candidate.rightPreset : DEFAULT_BURST_LAB_SETTINGS.rightPreset,
  };
}

export function loadBurstLabSettings(storage?: Pick<Storage, 'getItem'>): BurstLabSettings {
  if (!storage) return DEFAULT_BURST_LAB_SETTINGS;
  try {
    const raw = storage.getItem(BURST_LAB_STORAGE_KEY);
    return raw ? normalizeBurstLabSettings(JSON.parse(raw)) : DEFAULT_BURST_LAB_SETTINGS;
  } catch {
    return DEFAULT_BURST_LAB_SETTINGS;
  }
}

export function saveBurstLabSettings(
  settings: BurstLabSettings,
  storage?: Pick<Storage, 'setItem'>,
): void {
  if (!storage) return;
  try {
    storage.setItem(BURST_LAB_STORAGE_KEY, JSON.stringify(normalizeBurstLabSettings(settings)));
  } catch {
    // The laboratory remains usable when storage is unavailable or full.
  }
}

export function clampBurstLabProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function swapBurstLabPresets(settings: BurstLabSettings): BurstLabSettings {
  return { ...settings, leftPreset: settings.rightPreset, rightPreset: settings.leftPreset };
}

export function createBurstLabSeed(pattern: BurstPattern, caliber: number, replay: number): number {
  const source = `${pattern}|${caliber}|${replay}`;
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
