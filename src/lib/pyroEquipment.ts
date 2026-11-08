/**
 * pyroEquipment — real pyrotechnic products (the operator's own stock)
 * described by the three numbers a pyrotechnician actually has on the
 * supplier sheet: caliber (mm), launch velocity (m/s) and burn time (s).
 *
 * Pure module (no React / three.js). It converts an equipment record into
 * the canonical `Effect` used by library, timeline and 3D renderer, and
 * applies per-cue overrides on top of any effect.
 *
 * Ballistic model: the existing caliber tables in pyroPhysics put the break
 * at ~41 % of the vacuum apex (drag + early break). Using the same factor
 * keeps user equipment coherent with every catalog shell:
 *   breakHeight = BREAK_FRACTION · v² / (2g)
 *   liftTime    = v/g · (1 − √(1 − BREAK_FRACTION))
 */
import type { Effect, PartType } from '@/data/effectLibrary';
import { getBreakHeight, getMortarVelocity } from '@/lib/pyroPhysics';

export const GRAVITY_MS2 = 9.81;
/** Break height as a fraction of the vacuum apex (fit of the caliber tables). */
export const BREAK_FRACTION = 0.41;
export const MM_PER_INCH = 25.4;

export const EQUIPMENT_LIMITS = {
  caliberMm: { min: 10, max: 400 },
  muzzleVelocity: { min: 5, max: 250 },
  burnTime: { min: 0.1, max: 300 },
} as const;

export const EQUIPMENT_ID_PREFIX = 'eq-';

export interface PyroEquipment {
  id: string;
  name: string;
  supplier: string;
  partNumber: string;
  partType: PartType;
  caliberMm: number;
  /** Launch (muzzle) velocity in m/s. */
  muzzleVelocity: number;
  /** Burn time of the effect in seconds (burst / fountain / cake duration). */
  burnTime: number;
  color: string;
  pattern?: string;
  shotCount?: number;
  /** Catalog effect this product was started from (keeps its look). */
  baseEffectId?: string;
  notes: string;
  updatedAt: number;
}

/** Part types whose launch velocity sets a break height in the sky. */
export const AERIAL_TYPES: ReadonlySet<PartType> = new Set<PartType>([
  'shell', 'single_shot', 'rocket', 'cake', 'candle', 'comet', 'mine',
]);

export const mmToInches = (mm: number) => mm / MM_PER_INCH;
export const inchesToMm = (inches: number) => inches * MM_PER_INCH;

export function breakHeightFromVelocity(v: number): number {
  if (!(v > 0)) return 0;
  return (BREAK_FRACTION * v * v) / (2 * GRAVITY_MS2);
}

export function liftTimeFromVelocity(v: number): number {
  if (!(v > 0)) return 0;
  return (v / GRAVITY_MS2) * (1 - Math.sqrt(1 - BREAK_FRACTION));
}

export function velocityFromBreakHeight(h: number): number {
  if (!(h > 0)) return 0;
  return Math.sqrt((h * 2 * GRAVITY_MS2) / BREAK_FRACTION);
}

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function isEquipmentEffectId(id: string | undefined | null): boolean {
  return !!id && id.startsWith(EQUIPMENT_ID_PREFIX);
}

export function newEquipmentId(): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${EQUIPMENT_ID_PREFIX}${rnd}`;
}

export interface EquipmentIssue {
  field: 'name' | 'caliberMm' | 'muzzleVelocity' | 'burnTime';
  message: string;
}

export function validateEquipment(eq: Pick<PyroEquipment, 'name' | 'caliberMm' | 'muzzleVelocity' | 'burnTime'>): EquipmentIssue[] {
  const issues: EquipmentIssue[] = [];
  if (!eq.name || !eq.name.trim()) issues.push({ field: 'name', message: 'Informe o nome do produto.' });
  const check = (field: EquipmentIssue['field'], value: number, label: string, unit: string) => {
    const lim = EQUIPMENT_LIMITS[field as keyof typeof EQUIPMENT_LIMITS];
    if (!Number.isFinite(value) || value < lim.min || value > lim.max) {
      issues.push({ field, message: `${label} deve ficar entre ${lim.min} e ${lim.max} ${unit}.` });
    }
  };
  check('caliberMm', eq.caliberMm, 'Calibre', 'mm');
  check('muzzleVelocity', eq.muzzleVelocity, 'Velocidade', 'm/s');
  check('burnTime', eq.burnTime, 'Tempo de queima', 's');
  return issues;
}

/** Build the canonical Effect the library, timeline and renderer consume. */
export function equipmentToEffect(eq: PyroEquipment, base?: Effect): Effect {
  const caliber = round(mmToInches(eq.caliberMm), 2);
  const aerial = AERIAL_TYPES.has(eq.partType);
  const breakH = aerial ? round(breakHeightFromVelocity(eq.muzzleVelocity), 1) : undefined;
  const lift = aerial ? round(liftTimeFromVelocity(eq.muzzleVelocity), 2) : undefined;
  return {
    ...(base ?? {}),
    id: eq.id,
    name: eq.name,
    category: 'meus-equipamentos',
    type: 'firework',
    color: eq.color || base?.color || '#FFD27A',
    duration: eq.burnTime,
    cost: base?.cost ?? 0,
    icon: base?.icon ?? '🎇',
    partType: eq.partType,
    caliber,
    heightMeters: breakH ?? base?.heightMeters,
    prefire: lift ?? base?.prefire,
    pattern: eq.pattern || base?.pattern,
    shotCount: eq.shotCount ?? base?.shotCount,
    // A user product is authoritative: drop catalog VDL so it cannot
    // re-derive caliber/height over the operator's numbers.
    vdl: undefined,
    muzzleVelocity: eq.muzzleVelocity,
    breakHeightMeters: breakH,
    burnTimeSeconds: eq.burnTime,
  };
}

/** Pre-fill an equipment record from a catalog effect. */
export function equipmentFromEffect(effect: Effect, id = newEquipmentId()): PyroEquipment {
  const caliberIn = effect.caliber && effect.caliber > 0 ? effect.caliber : 3;
  const height = effect.heightMeters && effect.heightMeters > 20
    ? effect.heightMeters
    : getBreakHeight(caliberIn);
  const v = effect.muzzleVelocity ?? (velocityFromBreakHeight(height) || getMortarVelocity(caliberIn));
  return {
    id,
    name: effect.name,
    supplier: '',
    partNumber: '',
    partType: (effect.partType ?? 'shell') as PartType,
    caliberMm: Math.round(inchesToMm(caliberIn)),
    muzzleVelocity: round(v, 0),
    burnTime: round(effect.duration > 0 ? effect.duration : 2.5, 1),
    color: effect.color,
    pattern: effect.pattern,
    shotCount: effect.shotCount,
    baseEffectId: effect.id,
    notes: '',
    updatedAt: Date.now(),
  };
}

export function blankEquipment(id = newEquipmentId()): PyroEquipment {
  return {
    id,
    name: '',
    supplier: '',
    partNumber: '',
    partType: 'shell',
    caliberMm: 75,
    muzzleVelocity: 70,
    burnTime: 2.5,
    color: '#FFD27A',
    pattern: 'peony',
    notes: '',
    updatedAt: Date.now(),
  };
}

/** Per-cue programming fields (all optional, stored on the timeline item). */
export interface CueProgramming {
  caliberOverrideMm?: number;
  velocityOverride?: number;
  burnTimeOverride?: number;
}

const PROGRAMMING_KEYS = ['caliberOverrideMm', 'velocityOverride', 'burnTimeOverride', 'durationOverride'] as const;

/** Serialise per-cue programming for cloud storage (null when nothing set). */
export function cueProgrammingToJson(item: CueProgramming & { durationOverride?: number }): Record<string, number> | null {
  const out: Record<string, number> = {};
  for (const k of PROGRAMMING_KEYS) {
    const v = item[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

export function cueProgrammingFromJson(raw: unknown): CueProgramming & { durationOverride?: number } {
  if (!raw || typeof raw !== 'object') return {};
  const out: CueProgramming & { durationOverride?: number } = {};
  for (const k of PROGRAMMING_KEYS) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

export function hasCueOverrides(item: CueProgramming | null | undefined): boolean {
  return !!item && (item.caliberOverrideMm != null || item.velocityOverride != null || item.burnTimeOverride != null);
}

/**
 * Apply per-cue caliber / velocity / burn time on top of an effect.
 * Caliber alone re-derives velocity from the caliber table; an explicit
 * velocity always wins for break height and lift time.
 */
export function applyCueOverrides<E extends Effect>(effect: E, item: CueProgramming | null | undefined): E {
  if (!hasCueOverrides(item)) return effect;
  const next: E = { ...effect };
  const aerial = AERIAL_TYPES.has((effect.partType ?? 'shell') as PartType);
  if (item!.caliberOverrideMm != null && item!.caliberOverrideMm > 0) {
    const inches = mmToInches(item!.caliberOverrideMm);
    next.caliber = inches;
    if (aerial && item!.velocityOverride == null && effect.muzzleVelocity == null) {
      const h = getBreakHeight(inches);
      next.breakHeightMeters = h;
      next.heightMeters = h;
      next.prefire = liftTimeFromVelocity(velocityFromBreakHeight(h));
    }
  }
  if (aerial && item!.velocityOverride != null && item!.velocityOverride > 0) {
    const v = item!.velocityOverride;
    next.muzzleVelocity = v;
    next.breakHeightMeters = breakHeightFromVelocity(v);
    next.heightMeters = next.breakHeightMeters;
    next.prefire = liftTimeFromVelocity(v);
  }
  if (item!.burnTimeOverride != null && item!.burnTimeOverride > 0) {
    next.burnTimeSeconds = item!.burnTimeOverride;
    next.duration = item!.burnTimeOverride;
  }
  return next;
}

/** Numbers shown to the operator for any effect (after overrides). */
export function describeLaunch(effect: Effect): { caliberMm: number; velocity: number; breakHeight: number; liftTime: number; burnTime: number } {
  const caliberIn = effect.caliber && effect.caliber > 0 ? effect.caliber : 3;
  const breakHeight = effect.breakHeightMeters ?? getBreakHeight(caliberIn);
  const velocity = effect.muzzleVelocity ?? velocityFromBreakHeight(breakHeight);
  return {
    caliberMm: Math.round(inchesToMm(caliberIn)),
    velocity: round(velocity, 0),
    breakHeight: round(breakHeight, 0),
    liftTime: round(effect.prefire ?? liftTimeFromVelocity(velocity), 2),
    burnTime: round(effect.burnTimeSeconds ?? effect.duration, 1),
  };
}
