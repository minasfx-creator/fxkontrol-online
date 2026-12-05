/**
 * ─── Pyrotechnic Physics Engine ─────────────────────────────────────
 * Real-world ballistics based on Finale 3D manual.
 * Refactored: uses interpolateTable to eliminate code duplication.
 * 
 * Caliber reference (real-world):
 *   1" = 10-20m, 1.5" = 20-30m, 2" = 30-45m, 3" = 50-70m
 *   4" = 75-100m, 5" = 100-130m, 6" = 130-170m, 8" = 170-220m
 *   10" = 220-270m, 12" = 270-300m
 */

import { interpolateTable, interpolateTableRound, type LookupTable } from './interpolateTable';
import {
  atmosphericCurl, ogiveCount, ringDir,
  randomShellSpin, spinTangentialVelocity, asymmetryGain,
} from './starBallistics';
import { isEnabled } from './featureFlags';

// ── Fibonacci sphere distribution (golden angle) ────────────────────
// Produces near-uniform point distribution on a sphere; index-based so
// the silhouette is visibly round/full even at low star counts.
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
function fibonacciSphereDir(
  i: number,
  count: number,
  jitterRad: number = 0.05,
  rand: () => number = Math.random,
): { sx: number; sy: number; sz: number; theta: number } {
  // y in (-1, 1), avoid exact poles
  const y = 1 - (2 * (i + 0.5)) / count;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const baseTheta = GOLDEN_ANGLE * i;
  // Per-star jitter on theta + small radial jitter so it doesn't look
  // mathematically perfect (still much more uniform than pure Math.random).
  const theta = baseTheta + (rand() - 0.5) * 2 * jitterRad;
  const yJ = Math.max(-0.999, Math.min(0.999, y + (rand() - 0.5) * jitterRad * 0.5));
  const rJ = Math.sqrt(Math.max(0, 1 - yJ * yJ));
  return {
    sx: Math.cos(theta) * rJ,
    sy: yJ,
    sz: Math.sin(theta) * rJ,
    theta,
  };
}

// ── Constants ───────────────────────────────────────────────────────

export const GRAVITY = -9.81; // m/s²
// Drag coefficients for quadratic drag model: F_drag = k * v²
// Light sparks decelerate fast, heavy embers maintain trajectory
export const AIR_DRAG = 0.06;   // default shell body drag
export const STAR_DRAG = 0.10;  // star particle drag (medium)

/** Drag coefficient ranges by particle type (for per-particle variance) */
export const DRAG_TABLE = {
  spark_light: { min: 0.08, max: 0.15 },   // charcoal, light metals
  ember_medium: { min: 0.04, max: 0.08 },  // standard stars
  fragment_heavy: { min: 0.01, max: 0.04 }, // titanium, iron
} as const;

// ── Lookup Tables (sub-2" calibers added per Finale manual) ─────────

// Calibrated against real-world field measurements (NFPA 1123 / Skylighter / PIROEX)
const MORTAR_VELOCITY: LookupTable = {
  1: 30, 1.5: 45, 2: 55, 3: 70, 4: 85, 5: 95, 6: 110, 8: 125, 10: 135, 12: 145, 16: 160,
};

// Break height = the Finale 3D caliber profile (manufacturerCalibration), the
// same numbers the effect libraries declare (≈ 55 m for 3", 140 m for 6").
// The renderer used to break shells almost twice as high as the library said.
const BREAK_HEIGHT: LookupTable = {
  1: 15, 1.5: 25, 2: 35, 2.5: 45, 3: 55, 4: 80, 5: 110, 6: 140, 8: 190, 10: 240, 12: 280, 16: 330,
};

const BREAK_SPEED: LookupTable = {
  1: 12, 1.5: 18, 2: 24, 3: 35, 4: 45, 5: 55, 6: 65, 8: 78, 10: 90, 12: 100, 16: 115,
};

const STAR_COUNT: LookupTable = {
  1: 30, 1.5: 55, 2: 80, 3: 150, 4: 250, 5: 350, 6: 500, 8: 700, 10: 900, 12: 1100,
};

const STAR_LIFETIME: LookupTable = {
  1: 0.8, 1.5: 1.1, 2: 1.4, 3: 1.6, 4: 2.2, 5: 2.8, 6: 3.5, 8: 4.5, 10: 6.0, 12: 7.5,
};

// ── Caliber-Based Functions ─────────────────────────────────────────

export function getMortarVelocity(caliberInches: number): number {
  return interpolateTable(MORTAR_VELOCITY, caliberInches, 68);
}

export function getBreakHeight(caliberInches: number): number {
  return interpolateTable(BREAK_HEIGHT, caliberInches, 80);
}

export function getBreakSpeed(caliberInches: number): number {
  return interpolateTable(BREAK_SPEED, caliberInches, 38);
}

export function getStarCount(caliberInches: number): number {
  return interpolateTableRound(STAR_COUNT, caliberInches, 250);
}

export function getLiftTime(caliberInches: number): number {
  const breakH = getBreakHeight(caliberInches);
  const v0 = getMortarVelocity(caliberInches);
  const discriminant = 1 - 2 * Math.abs(GRAVITY) * breakH / (v0 * v0);
  return v0 / Math.abs(GRAVITY) * (1 - Math.sqrt(Math.max(0, discriminant)));
}

export function getStarLifetime(caliberInches: number): number {
  return interpolateTable(STAR_LIFETIME, caliberInches, 1.6);
}

export function getStarSpread(caliberInches: number): number {
  return 8 + caliberInches * 8;
}

// Safety distance (NFPA 1123)
const SAFETY_DISTANCE: LookupTable = {
  1: 40, 1.5: 40, 2: 40, 3: 70, 4: 100, 5: 140, 6: 175, 8: 210, 10: 280, 12: 300,
};

export function getSafetyDistance(caliberInches: number): number {
  return interpolateTable(SAFETY_DISTANCE, caliberInches, 70);
}

// ── Real Burst Heights (NFPA / Skylighter reference) ────────────────
// These are actual field-measured burst heights, much higher than viewport-scaled values.
// Used for safety radius calculations and regulatory compliance, NOT for viewport rendering.

const REAL_BURST_HEIGHT_NFPA: LookupTable = {
  3: 105, 4: 140, 5: 190, 6: 260, 8: 330, 10: 380, 12: 420,
};

/** Real-world burst height from NFPA data (meters). For safety calculations only. */
export function getRealBurstHeight(caliberInches: number): number {
  return interpolateTable(REAL_BURST_HEIGHT_NFPA, caliberInches, 150);
}

// ── NEB/T M-251 Minimum Burst Heights (regulatory) ──────────────────
// Item 24c — minimum burst altitudes by outer diameter range (mm).
// Used for conformity validation against Chinese/Brazilian import standards.

export interface BurstHeightRange {
  minOD: number;   // mm
  maxOD: number;   // mm (Infinity for open-ended)
  minHeight: number; // meters
}

export const MIN_BURST_HEIGHT_NEBT: BurstHeightRange[] = [
  { minOD: 0,     maxOD: 45,    minHeight: 15 },
  { minOD: 45,    maxOD: 55,    minHeight: 25 },
  { minOD: 55,    maxOD: 76.2,  minHeight: 55 },
  { minOD: 76.2,  maxOD: 101.6, minHeight: 70 },
  { minOD: 101.6, maxOD: 127.0, minHeight: 85 },
  { minOD: 127.0, maxOD: 203.2, minHeight: 120 },
  { minOD: 203.2, maxOD: Infinity, minHeight: 200 },
];

/** Get NEB/T M-251 minimum burst height for a given shell outer diameter (mm). */
export function getMinBurstHeightNEBT(outerDiameterMm: number): number {
  for (const range of MIN_BURST_HEIGHT_NEBT) {
    if (outerDiameterMm >= range.minOD && outerDiameterMm < range.maxOD) {
      return range.minHeight;
    }
  }
  return 200; // fallback for very large shells
}

/** Convert caliber inches to approximate outer diameter mm (with casing). */
export function caliberToOuterDiameterMm(caliberInches: number): number {
  // Typical shell OD ≈ caliber * 25.4 * ~0.9 (bore-to-OD ratio varies)
  // FFIC data: 2.5"→58mm, 3"→69mm, 4"→89mm, 5"→117mm, 6"→144mm
  const ffic: LookupTable = { 2.5: 58, 3: 69, 4: 89, 5: 117, 6: 144, 8: 190, 10: 240, 12: 290 };
  return interpolateTable(ffic, caliberInches, caliberInches * 24);
}

/** Check if a burst height meets NEB/T M-251 requirements. */
export function isNEBTCompliant(caliberInches: number, burstHeightM: number): boolean {
  const od = caliberToOuterDiameterMm(caliberInches);
  return burstHeightM >= getMinBurstHeightNEBT(od);
}

// ── Cake sub-1" calibration (FFIC laudo 2726000009) ─────────────────
// 20mm (≈0.8") cake shots: 6.65g effect, 1.93g lift, tube 172×25×20mm
export const CAKE_20MM = {
  caliberInches: 0.8,
  effectChargeG: 6.65,
  liftChargeG: 1.93,
  tubeLengthMm: 172,
  tubeOdMm: 25,
  tubeIdMm: 20,
  particlesPerShot: 12,
  fuseTimeSec: { min: 6.2, max: 7.3, avg: 6.75 },
} as const;

// ── APA 87-1 Risk Division / Classification ─────────────────────────

/** Deflagration temperature range for pyrotechnic compositions (°C) */
export const DEFLAGRATION_TEMP_RANGE = { min: 1500, max: 4000 };

/** Detonation pressure range for high explosives (kPa) */
export const DETONATION_PRESSURE_RANGE = { min: 100000, max: 2000000 };

/** Black powder grade burn rate modifiers (matches particleChemistry.ts) */
export const BP_GRADE_BURN_MODIFIER: Record<string, number> = {
  cannon: 1.0, '4fa': 1.3, meal_d: 2.0, '5fg': 3.0,
};

// ── Type-Aware Physics Helpers (Finale 3D Manual Table 2) ───────────

/** Finale part types */
export type FinalePartType = 'shell' | 'cake' | 'candle' | 'mine' | 'comet' | 'gerb' | 'waterfall' | 'fan' | 'flame' | 'sfx' | 'single_shot' | 'ground' | 'rocket' | 'light' | 'girandola';

/**
 * Shell prefire = break time (time from mortar to burst).
 * Per Finale manual: prefire does NOT affect apex height, only timing.
 */
export function getShellPrefire(caliberInches: number): number {
  return getLiftTime(caliberInches);
}

/**
 * Cake prefire = lift time of sub-shells.
 * Per Finale manual: blank/0 prefire → auto-calculate from caliber.
 * Setting prefire < lift time makes shells break on the way up (bad).
 */
export function getCakePrefire(caliberInches: number, explicitPrefire?: number): number {
  const liftTime = getLiftTime(caliberInches);
  if (explicitPrefire === undefined || explicitPrefire <= 0) {
    return liftTime; // auto-calculate
  }
  // Warn-clamp: prefire < liftTime * 0.7 would make shells break on the way up
  return Math.max(explicitPrefire, liftTime * 0.7);
}

/**
 * Cake/Candle total duration = time from first launch to last break.
 * Different from shell duration (which is star lifetime).
 */
export function getCakeDuration(shotCount: number, intervalMs: number): number {
  return (shotCount - 1) * (intervalMs / 1000);
}

/**
 * Get type-appropriate prefire based on Finale manual Table 2.
 */
export function getTypedPrefire(partType: FinalePartType, caliberInches: number, explicitPrefire?: number): number {
  switch (partType) {
    case 'shell':
    case 'single_shot':
      return explicitPrefire && explicitPrefire > 0 ? explicitPrefire : getShellPrefire(caliberInches);
    case 'cake':
    case 'candle':
      return getCakePrefire(caliberInches, explicitPrefire);
    case 'comet':
    case 'mine':
      return 0; // prefire only matters for script timing, not simulation
    case 'gerb':
    case 'waterfall':
    case 'fan':
    case 'flame':
    case 'sfx':
    case 'ground':
    case 'light':
      return 0;
    case 'rocket':
      return explicitPrefire && explicitPrefire > 0 ? explicitPrefire : 0.5; // motor ignition delay
    default:
      return getShellPrefire(caliberInches);
  }
}

/**
 * Get type-appropriate duration based on Finale manual Table 2.
 */
export function getTypedDuration(
  partType: FinalePartType,
  caliberInches: number,
  baseDuration: number,
  shotCount?: number,
  intervalMs?: number,
): number {
  switch (partType) {
    case 'shell':
    case 'single_shot':
    case 'comet':
    case 'mine':
      return getStarLifetime(caliberInches); // star lifetime
    case 'cake':
    case 'candle':
      if (shotCount && shotCount > 1 && intervalMs) {
        return getCakeDuration(shotCount, intervalMs);
      }
      return baseDuration; // use VDL-specified duration
    case 'gerb':
    case 'waterfall':
    case 'fan':
    case 'flame':
    case 'sfx':
    case 'ground':
      return baseDuration; // continuous effect time
    case 'rocket':
      return baseDuration * 1.5; // rockets have longer visible time
    case 'light':
      return baseDuration;
    default:
      return baseDuration;
  }
}

/**
 * Get type-appropriate height interpretation.
 * Shells: ballistic apex height.
 * Gerbs/Fountains: spark cloud top (not ballistic).
 */
export function getTypedHeight(partType: FinalePartType, caliberInches: number, explicitHeight?: number): number {
  switch (partType) {
    case 'shell':
    case 'single_shot':
    case 'cake':
    case 'candle':
      return explicitHeight ?? getBreakHeight(caliberInches);
    case 'gerb':
    case 'waterfall':
    case 'fan':
      // Spark cloud height — not ballistic, use explicit or small default
      return explicitHeight ?? Math.min(15, caliberInches * 3);
    case 'rocket':
      return explicitHeight ?? getBreakHeight(caliberInches) * 1.3; // rockets go higher
    default:
      return explicitHeight ?? getBreakHeight(caliberInches);
  }
}

// ── Rocket Physics ──────────────────────────────────────────────────

/** Rocket motor thrust table: caliber → { thrust (N), burnTime (s) } */
const ROCKET_MOTOR_THRUST: Record<number, { thrust: number; burnTime: number }> = {
  1: { thrust: 8, burnTime: 0.8 },
  2: { thrust: 20, burnTime: 1.2 },
  3: { thrust: 40, burnTime: 1.5 },
  4: { thrust: 70, burnTime: 1.8 },
  5: { thrust: 100, burnTime: 2.0 },
  6: { thrust: 140, burnTime: 2.2 },
};

export function getRocketMotorBurnTime(caliberInches: number): number {
  const keys = Object.keys(ROCKET_MOTOR_THRUST).map(Number).sort((a, b) => a - b);
  if (caliberInches <= keys[0]) return ROCKET_MOTOR_THRUST[keys[0]].burnTime;
  if (caliberInches >= keys[keys.length - 1]) return ROCKET_MOTOR_THRUST[keys[keys.length - 1]].burnTime;
  for (let i = 0; i < keys.length - 1; i++) {
    if (caliberInches >= keys[i] && caliberInches <= keys[i + 1]) {
      const t = (caliberInches - keys[i]) / (keys[i + 1] - keys[i]);
      return ROCKET_MOTOR_THRUST[keys[i]].burnTime * (1 - t) + ROCKET_MOTOR_THRUST[keys[i + 1]].burnTime * t;
    }
  }
  return 1.5;
}

export function getRocketApogee(caliberInches: number): number {
  // Rockets go ~30% higher than shells of same caliber
  return getBreakHeight(caliberInches) * 1.3;
}

// ── Historical Rocket Construction Tables ───────────────────────────
// From Pyrotechny 1829 "Endless Amusement" & Anderson 1696 "The Making of Rockets"

/** Mallet strokes per ladle of charge, by rocket weight (Pyrotechny 1829) */
export const ROCKET_MALLET_STROKES: Record<string, number> = {
  '4oz': 16, '8oz': 20, '1lb': 28, '2lb': 36, '4lb': 42, '6lb': 56,
};

/** Rocket stick length in feet, by rocket weight (Pyrotechny 1829) */
export const ROCKET_STICK_LENGTH: Record<string, number> = {
  '4oz': 5.25, '8oz': 6.5, '1lb': 8.2, '2lb': 9.3, '4lb': 10, '6lb': 11,
};

/** Bore diameter = 1/3 rocket exterior diameter (Anderson 1696) */
export const ROCKET_BORE_RATIO = 1 / 3;

/** Composition fill height = 4 × rocket diameter (Anderson 1696) */
export const ROCKET_FILL_DIAMETERS = 4;

/** Bore depth = 2-3 diameters (Anderson 1696) */
export const ROCKET_BORE_DEPTH_DIAMETERS = { min: 2, max: 3 };

/** Get stick length for a given rocket weight (returns feet) */
export function getRocketStickLength(weightLabel: string): number {
  return ROCKET_STICK_LENGTH[weightLabel] ?? 8.2;
}

/** Get mallet strokes for a given rocket weight */
export function getRocketMalletStrokes(weightLabel: string): number {
  return ROCKET_MALLET_STROKES[weightLabel] ?? 28;
}

// ── Caliber-Aware Particle Scaling (Manual de Pirotecnia) ───────────

/** Particle visual size by caliber (quadratic relationship — star area ∝ caliber²) */
const PARTICLE_SIZE: LookupTable = {
  1: 0.3, 2: 0.6, 3: 1.0, 4: 1.5, 5: 2.0, 6: 2.5, 8: 3.5, 10: 4.2, 12: 5.0,
};

/** Cake sub-shell particles per shot */
const CAKE_PARTICLES_PER_SHOT: LookupTable = {
  0.5: 10, 1: 15, 1.5: 25, 2: 35, 3: 65, 4: 100, 5: 150,
};

/** Gerb particle count by caliber */
const GERB_PARTICLE_COUNT: LookupTable = {
  1: 150, 2: 250, 3: 350, 4: 500, 6: 700,
};

/** Burst smoke density multiplier by caliber */
const BURST_SMOKE_DENSITY: LookupTable = {
  1: 0.4, 2: 0.6, 3: 0.8, 4: 1.0, 5: 1.3, 6: 1.6, 8: 2.2, 10: 2.8, 12: 3.5,
};

export function getParticleSize(caliberInches: number): number {
  return interpolateTable(PARTICLE_SIZE, caliberInches, 1.0);
}

export function getCakeParticlesPerShot(caliberInches: number): number {
  return interpolateTableRound(CAKE_PARTICLES_PER_SHOT, caliberInches, 35);
}

export function getGerbParticleCount(caliberInches: number): number {
  return interpolateTableRound(GERB_PARTICLE_COUNT, caliberInches, 350);
}

export function getBurstSmokeDensity(caliberInches: number): number {
  return interpolateTable(BURST_SMOKE_DENSITY, caliberInches, 1.0);
}

// ── Material Classification (Manual de Pirotecnia RD 989/2015) ──────

export type MaterialType = 'detonante' | 'pirotecnica';
export type RiskDivision = '1.1' | '1.3' | '1.4';

export function getMaterialType(pattern: string): MaterialType {
  const detonantPatterns = ['sphere', 'salute', 'thunder', 'report'];
  return detonantPatterns.some(p => pattern.toLowerCase().includes(p)) ? 'detonante' : 'pirotecnica';
}

export function getRiskDivision(caliberInches: number, materialType: MaterialType): RiskDivision {
  if (materialType === 'detonante' && caliberInches >= 3) return '1.1';
  if (caliberInches <= 1.5) return '1.4';
  return '1.3';
}

/** Lift smoke configuration based on pólvora negra (KNO3+C+S) chemistry */
export const LIFT_SMOKE_CONFIG = {
  black_powder: { color: '#B8A87A', density: 1.4, riseSpeed: 0.3 },
  flash: { color: '#CCCCCC', density: 0.8, riseSpeed: 0.5 },
  composite: { color: '#999999', density: 1.0, riseSpeed: 0.4 },
} as const;

export type LiftChargeType = keyof typeof LIFT_SMOKE_CONFIG;

export function createRocketTrail(motorBurnTime: number): ParticleState {
  const spread = 0.08;
  return {
    x: (Math.random() - 0.5) * spread,
    y: 0,
    z: (Math.random() - 0.5) * spread,
    vx: (Math.random() - 0.5) * 2,
    vy: -8 - Math.random() * 4, // exhaust downward
    vz: (Math.random() - 0.5) * 2,
    life: 0,
    maxLife: 0.2 + Math.random() * 0.3,
    brightness: 1,
  };
}

// ── Multi-Break Timings ─────────────────────────────────────────────

export interface MultiBreakTiming {
  height: number;
  delay: number;
  starCount: number;
}

export function createMultiBreakTimings(caliber: number, breakCount: number): MultiBreakTiming[] {
  const baseHeight = getBreakHeight(caliber);
  const baseStars = getStarCount(caliber);
  const timings: MultiBreakTiming[] = [];
  const heightFactors = [1.0, 0.7, 0.5, 0.35];
  const starFactors = [0.5, 0.3, 0.15, 0.05];
  
  for (let i = 0; i < Math.min(breakCount, 4); i++) {
    timings.push({
      height: baseHeight * heightFactors[i],
      delay: i * (0.3 + Math.random() * 0.2),
      starCount: Math.round(baseStars * (i === 0 ? starFactors[0] + 0.5 : starFactors[i])),
    });
  }
  return timings;
}

// ── Glitter Trail Particle ──────────────────────────────────────────

export function createGlitterTrailParticle(parent: ParticleState): ParticleState {
  return {
    x: parent.x + (Math.random() - 0.5) * 0.1,
    y: parent.y + (Math.random() - 0.5) * 0.1,
    z: parent.z + (Math.random() - 0.5) * 0.1,
    vx: parent.vx * 0.1 + (Math.random() - 0.5) * 0.5,
    vy: parent.vy * 0.1 - 0.5,
    vz: parent.vz * 0.1 + (Math.random() - 0.5) * 0.5,
    life: 0,
    maxLife: 0.2 + Math.random() * 0.15,
    brightness: 0.6 + Math.random() * 0.4,
  };
}

// ── Particle Physics ────────────────────────────────────────────────

export interface ParticleState {
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  brightness: number;
  seed?: number; // for falling leaves oscillation
  decayRate?: number;      // k in I=I0*e^(-kt). Default 1.2 (medium)
  windInfluence?: number;  // 0-1 wind factor. Default 0.6 (ember)
}

export interface StepModifiers {
  fallingLeaves?: boolean;
  reducedGravity?: number; // 0-1 factor
  tipCurlFactor?: number;  // progressive gravity after 70% life (chrysanthemum)
  tipCurlLifeRatio?: number; // current life ratio for tip curl calc
  willowDroop?: boolean;   // progressive heavy droop after 50% life (willow charcoal stars)
  willowLifeRatio?: number; // current life ratio for willow droop calc
  horsetailDroop?: boolean;   // progressive heavy droop — charcoal weight ramp to 6x
  horsetailLifeRatio?: number;
  coconutPhase?: 'ascent' | 'spread' | 'droop'; // 3-phase coconut tree gravity
  /** Aceleracao das correntes de ar de baixa frequencia [m/s^2]. 0/undefined = desligado. */
  airCurrent?: number;
  /** Relogio do efeito [s] usado para amostrar o campo de correntes de ar. */
  airTime?: number;
  /**
   * Altura do chao no MESMO referencial da particula. Bursts simulam em
   * coordenadas locais (origem = ponto de abertura), entao o chao fica em
   * -alturaDeAbertura. Default 0 (referencial de mundo).
   */
  groundY?: number;
}

/** Scratch reutilizado pelo campo de correntes de ar (zero-GC). */
const AIR_SCRATCH: [number, number, number] = [0, 0, 0];

export function stepParticle(
  p: ParticleState,
  dt: number,
  wind: [number, number, number],
  drag: number = AIR_DRAG,
  modifiers?: StepModifiers,
): void {
  const gravityFactor = modifiers?.reducedGravity ?? 1;
  // Apply gravity (reduced for falling leaves)
  // Tip curl: progressive gravity increase after 70% life (chrysanthemum signature)
  let tipCurlMult = 1;
  if (modifiers?.tipCurlFactor && modifiers.tipCurlLifeRatio !== undefined && modifiers.tipCurlLifeRatio > 0.7) {
    tipCurlMult = 1 + modifiers.tipCurlFactor * ((modifiers.tipCurlLifeRatio - 0.7) / 0.3);
  }
  // Willow droop: progressive heavy gravity after 50% life (charcoal star weight)
  let willowMult = 1;
  if (modifiers?.willowDroop && modifiers.willowLifeRatio !== undefined && modifiers.willowLifeRatio > 0.5) {
    willowMult = 1 + 3.5 * ((modifiers.willowLifeRatio - 0.5) / 0.5);
  }
  // Horsetail droop: heavier charcoal — ramp to 6x after 50% life
  let horsetailMult = 1;
  if (modifiers?.horsetailDroop && modifiers.horsetailLifeRatio !== undefined && modifiers.horsetailLifeRatio > 0.5) {
    horsetailMult = 1.2 + 4.8 * ((modifiers.horsetailLifeRatio - 0.5) / 0.5);
  }
  // Coconut tree 3-phase gravity
  let coconutMult = 1;
  if (modifiers?.coconutPhase) {
    coconutMult = modifiers.coconutPhase === 'ascent' ? 0.4
      : modifiers.coconutPhase === 'spread' ? 1.5
      : 5.0; // droop
  }
  p.vy += GRAVITY * gravityFactor * tipCurlMult * willowMult * horsetailMult * coconutMult * dt;
  
  // Apply wind forces — per-particle type influence
  const windFactor = p.windInfluence ?? 0.6;
  p.vx += wind[0] * dt * windFactor;
  p.vy += wind[1] * dt * windFactor;
  p.vz += wind[2] * dt * windFactor;

  // Falling leaves: sinusoidal lateral oscillation
  if (modifiers?.fallingLeaves && p.seed !== undefined) {
    const osc = Math.sin(p.life * 2 + p.seed * 6.28) * 0.5;
    p.vx += osc * dt;
    p.vz += Math.cos(p.life * 1.5 + p.seed * 3.14) * 0.3 * dt;
  }
  
  // Correntes de ar atmosfericas: ruido de baixa frequencia sobreposto ao vento
  // medio. E o que tira a "queda de laboratorio" dos rastros longos.
  if (modifiers?.airCurrent) {
    atmosphericCurl(p.x, p.y, p.z, modifiers.airTime ?? p.life, AIR_SCRATCH);
    const a = modifiers.airCurrent * windFactor * dt;
    p.vx += AIR_SCRATCH[0] * a;
    p.vy += AIR_SCRATCH[1] * a;
    p.vz += AIR_SCRATCH[2] * a;
  }

  // Apply aerodynamic drag — QUADRATIC model: F_drag = k * v²
  // More physically accurate: high-speed particles decelerate much faster
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
  if (speed > 0.01) {
    const dragForce = drag * speed * speed; // k * v² (quadratic)
    const decel = Math.min(dragForce * dt / speed, 0.95); // cap to prevent sign flip
    p.vx -= p.vx * decel;
    p.vy -= p.vy * decel;
    p.vz -= p.vz * decel;
  }
  
  // Integrate position
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
  
  // Ground collision
  const groundY = modifiers?.groundY ?? 0;
  if (p.y < groundY) {
    p.y = groundY;
    p.vy = 0;
    p.vx *= 0.5;
    p.vz *= 0.5;
  }
  
  // Update lifecycle
  p.life += dt;
  // Exponential brightness decay: I = I0 * e^(-k*t)
  // k varies by effect: 2.0 (fast/dahlia), 1.2 (medium/peony), 0.6 (slow/willow)
  const lifeRatio = p.life / p.maxLife;
  const k = p.decayRate ?? 1.2;
  p.brightness = Math.max(0, Math.exp(-k * lifeRatio));
}

// ── Shell Burst Patterns ────────────────────────────────────────────

export type BurstPattern = 
  | 'sphere' | 'ring' | 'willow' | 'palm' | 'peony' 
  | 'chrysanthemum' | 'kamuro' | 'crossette' | 'dahlia' | 'brocade'
  | 'brocade_crown' | 'horsetail' | 'coconut_tree';

/** Generate spherical direction vector */
function randomSphericalDir(rand: () => number = Math.random): { sx: number; sy: number; sz: number; theta: number } {
  const theta = rand() * Math.PI * 2;
  const phi = Math.acos(2 * rand() - 1);
  return {
    sx: Math.sin(phi) * Math.cos(theta),
    sy: Math.cos(phi),          // Y = UP
    sz: Math.sin(phi) * Math.sin(theta),
    theta,
  };
}

export function createShellBurst(
  count: number,
  breakSpeed: number,
  pattern: BurstPattern = 'peony',
  starLifetime: number = 2,
  rand: () => number = Math.random,
): ParticleState[] {
  const particles: ParticleState[] = [];

  // Shape polish v1: Fibonacci-sphere seeding for spherical-symmetric
  // patterns produces a visibly rounder, denser silhouette. Ring keeps
  // pure azimuthal seeding; palm/peony keep their cluster logic.
  const polish = isEnabled('r_shape_polish_v1');
  const USE_FIBONACCI: Record<string, boolean> = {
    sphere: true, chrysanthemum: true, dahlia: true, brocade: true,
    brocade_crown: true, willow: true, kamuro: true, crossette: true,
    horsetail: true, coconut_tree: true,
  };

  // ── Giro residual do morteiro (per-burst) ─────────────────────────
  // A bomba sobe girando: o padrao nasce inclinado, ganha componente
  // tangencial (omega x r) e a quebra e assimetrica. Padroes "com topo"
  // (willow/kamuro/horsetail/palm) recebem inclinacao reduzida para nao
  // perder a leitura de gravidade, mas nunca ficam alinhados ao eixo do mundo.
  const shellSpin = isEnabled('r_shell_spin_v1');
  const spin = randomShellSpin(rand);
  const gravityOriented = pattern === 'willow' || pattern === 'kamuro'
    || pattern === 'horsetail' || pattern === 'palm' || pattern === 'coconut_tree';
  const tiltScale = shellSpin ? (gravityOriented ? 0.35 : 1) : 1;

  const spinYaw   = shellSpin ? spin.yaw   : (rand() - 0.5) * Math.PI * 2;
  const spinRoll  = (shellSpin ? spin.roll  : (rand() - 0.5) * (Math.PI / 3)) * tiltScale;
  const spinPitch = (shellSpin ? spin.pitch : (rand() - 0.5) * (Math.PI / 4)) * tiltScale;
  const cy = Math.cos(spinYaw),   sy2 = Math.sin(spinYaw);
  const cr = Math.cos(spinRoll),  sr = Math.sin(spinRoll);
  const cp = Math.cos(spinPitch), sp = Math.sin(spinPitch);

  // Raio efetivo da esfera de estrelas na quebra [m] e escala do tangencial.
  const breakRadius = 0.07;
  const tangential: [number, number, number] = [0, 0, 0];

  // Balistica v1: parametros de padrao resolvidos uma vez por burst.
  const ballistics = isEnabled('r_star_ballistics_v1');
  const ringTilt = shellSpin
    ? spin.pitch * 1.6
    : (rand() - 0.5) * (Math.PI / 2.2);  // ate ~+/-40 graus
  const ringRoll = shellSpin ? spin.roll : (rand() - 0.5) * (Math.PI / 3);
  const ogives = ogiveCount(count);
  const ogiveIdx = (i: number) => i % ogives;

  const applySpin = shellSpin
    ? pattern !== 'ring'   // o anel ja nasce inclinado via ringTilt/ringRoll
    : pattern !== 'ring' && pattern !== 'palm' && pattern !== 'willow' && pattern !== 'kamuro' && pattern !== 'horsetail';



  for (let i = 0; i < count; i++) {
    const useFib = polish && USE_FIBONACCI[pattern];
    const { sx, sy, sz, theta } = useFib
      ? fibonacciSphereDir(i, count, 0.06, rand)
      : randomSphericalDir(rand);
    let vx: number, vy: number, vz: number;
    let life = starLifetime * (0.7 + rand() * 0.3);

    switch (pattern) {
      case 'ring':
        if (ballistics) {
          // Quebra planar: espacamento azimutal uniforme + disco inclinado.
          // Theta aleatorio deixava buracos e grumos no anel.
          const rd = ringDir(i, count, ringTilt, ringRoll);
          vx = rd.sx * breakSpeed;
          vy = rd.sy * breakSpeed;
          vz = rd.sz * breakSpeed;
        } else {
          vx = Math.cos(theta) * breakSpeed;
          vy = (rand() - 0.5) * breakSpeed * 0.1;
          vz = Math.sin(theta) * breakSpeed;
        }
        break;
      case 'willow': {
        // Poucas ogivas pesadas carregando cachos de estrelas: e isso que faz
        // caudas grossas e separadas em vez de nevoa homogenea.
        let wsx = sx, wsy = sy, wsz = sz;
        if (ballistics) {
          const og = fibonacciSphereDir(ogiveIdx(i), ogives, 0.02, rand);
          const spreadRad = 0.055; // ~3 graus de abertura dentro do cacho
          wsx = og.sx + (rand() - 0.5) * spreadRad;
          wsy = og.sy + (rand() - 0.5) * spreadRad;
          wsz = og.sz + (rand() - 0.5) * spreadRad;
          const m = Math.hypot(wsx, wsy, wsz) || 1;
          wsx /= m; wsy /= m; wsz /= m;
        }
        vx = wsx * breakSpeed * 0.5;
        vy = wsy * breakSpeed * 0.5 + (polish ? 1.2 : 0); // slight upward bias → longer droop arc
        vz = wsz * breakSpeed * 0.5;
        life = starLifetime * ((polish ? 2.1 : 1.8) + rand() * 1.3);
        break;
      }
      case 'palm': {
        // Palm: 6 symmetric fronds with upward bias
        const FROND_COUNT = 6;
        const frondIdx = i % FROND_COUNT;
        const frondAngle = (frondIdx / FROND_COUNT) * Math.PI * 2;
        const frondJitter = (rand() - 0.5) * 2 * (6 * Math.PI / 180); // ±6°
        const palmTheta = frondAngle + frondJitter;
        const palmPhi = rand() * Math.PI * 0.35; // upward cone
        const palmSpeed = breakSpeed * (0.6 + rand() * 0.4);
        vx = Math.sin(palmPhi) * Math.cos(palmTheta) * palmSpeed * 0.48;
        vy = Math.cos(palmPhi) * palmSpeed + breakSpeed * 0.4;
        vz = Math.sin(palmPhi) * Math.sin(palmTheta) * palmSpeed * 0.48;
        life = starLifetime * (1.5 + rand() * 0.5);
        break;
      }
      case 'chrysanthemum':
        vx = sx * breakSpeed;
        vy = sy * breakSpeed * 0.9;
        vz = sz * breakSpeed;
        life = starLifetime * (1.1 + rand() * 0.3);
        break;
      case 'kamuro':
        vx = sx * breakSpeed * 0.45;
        vy = sy * breakSpeed * 0.45 + 2;
        vz = sz * breakSpeed * 0.45;
        life = starLifetime * (2.5 + rand() * 1.5);
        break;
      case 'dahlia':
        vx = sx * breakSpeed * 1.4;
        vy = sy * breakSpeed * 1.3;
        vz = sz * breakSpeed * 1.4;
        life = starLifetime * (0.45 + rand() * 0.2);
        break;
      case 'brocade':
        vx = sx * breakSpeed * 0.7;
        vy = sy * breakSpeed * 0.7;
        vz = sz * breakSpeed * 0.7;
        life = starLifetime * (1.6 + rand() * 0.8);
        break;
      case 'crossette':
        vx = sx * breakSpeed * 0.8;
        vy = sy * breakSpeed * 0.8;
        vz = sz * breakSpeed * 0.8;
        break;
      case 'peony':
      default: {
        // Peony: 12 azimuthal petal clusters with ±8° jitter
        const PETAL_COUNT = 12;
        const petalIdx = i % PETAL_COUNT;
        const petalAngle = (petalIdx / PETAL_COUNT) * Math.PI * 2;
        const jitter = (rand() - 0.5) * 2 * (8 * Math.PI / 180);
        const clusterTheta = petalAngle + jitter;
        // Upper hemisphere bias for petal shape
        const clusterPhi = Math.acos(0.3 + rand() * 0.5);
        const csx = Math.sin(clusterPhi) * Math.cos(clusterTheta);
        const csy = Math.cos(clusterPhi);
        const csz = Math.sin(clusterPhi) * Math.sin(clusterTheta);
        const speedVariation = 0.85 + rand() * 0.15;
        vx = csx * breakSpeed * speedVariation;
        vy = csy * breakSpeed * speedVariation * 0.85 + 1;
        vz = csz * breakSpeed * speedVariation;
        break;
      }
    }

    // ── Natural variance (mandatory for realism) ──
    // Velocity: ±10% random variation per particle
    const velVariance = 0.90 + rand() * 0.20;
    vx *= velVariance;
    vy *= velVariance;
    vz *= velVariance;

    // Angular jitter: ±5° deviation from ideal trajectory
    const jitterRad = ((rand() - 0.5) * 10) * Math.PI / 180; // ±5°
    const cosJ = Math.cos(jitterRad);
    const sinJ = Math.sin(jitterRad);
    const jVx = vx * cosJ - vz * sinJ;
    const jVz = vx * sinJ + vz * cosJ;
    vx = jVx;
    vz = jVz;

    // ── Momento angular da bomba girando ──
    // Quebra assimetrica (um lado sai mais rapido) + componente tangencial
    // omega x r, que varre o buque em vez de deixar tudo radial perfeito.
    if (shellSpin) {
      const g = asymmetryGain(spin, sx, sy, sz);
      vx *= g; vy *= g; vz *= g;
      spinTangentialVelocity(spin, sx, sy, sz, breakRadius, tangential);
      vx += tangential[0];
      vy += tangential[1];
      vz += tangential[2];
    }


    // ── Per-burst random spin (yaw · pitch · roll) ──
    // Rotates the whole star velocity so identical patterns don't align to
    // world axes; makes back-to-back peonies/dahlias look distinct.
    if (applySpin) {
      // Ry(yaw)
      const rx1 =  vx * cy + vz * sy2;
      const rz1 = -vx * sy2 + vz * cy;
      // Rx(pitch)
      const ry2 =  vy * cp - rz1 * sp;
      const rz2 =  vy * sp + rz1 * cp;
      // Rz(roll)
      const rx3 =  rx1 * cr - ry2 * sr;
      const ry3 =  rx1 * sr + ry2 * cr;
      vx = rx3; vy = ry3; vz = rz2;
    }


    // Intensity: ±15% initial brightness variation
    const brightnessVariance = 0.85 + rand() * 0.30;

    // Timing: ±3% lifetime variation (fuse irregularity)
    life *= (0.97 + rand() * 0.06);

    // Assign decay rate by pattern
    const decayRate = (pattern === 'dahlia' || pattern === 'crossette') ? 2.0
      : (pattern === 'willow' || pattern === 'kamuro' || pattern === 'horsetail' || pattern === 'brocade' || pattern === 'brocade_crown') ? 0.6
      : 1.2; // peony, chrysanthemum, sphere, ring, palm, coconut_tree

    particles.push({ x: 0, y: 0, z: 0, vx, vy, vz, life: 0, maxLife: life, brightness: brightnessVariance, decayRate, windInfluence: 0.6 });
  }

  return particles;
}

// ── Mine Burst ──────────────────────────────────────────────────────

export function createMineBurst(count: number, speed: number, lifetime: number): ParticleState[] {
  const particles: ParticleState[] = [];
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const upAngle = Math.random() * Math.PI * 0.4;
    const s = speed * (0.5 + Math.random() * 0.5);
    particles.push({
      x: 0, y: 0.1, z: 0,
      vx: Math.cos(theta) * Math.sin(upAngle) * s,
      vy: Math.cos(upAngle) * s + speed * 0.3,
      vz: Math.sin(theta) * Math.sin(upAngle) * s,
      life: 0, maxLife: lifetime * (0.6 + Math.random() * 0.4), brightness: 1,
      decayRate: 1.2, windInfluence: 0.7,
    });
  }
  return particles;
}

// ── Gerb / Fountain ─────────────────────────────────────────────────

export function createGerbStream(height: number): ParticleState {
  // Gerb physics: emission velocity 5-20 m/s proportional to desired height
  // v = sqrt(2 * g * h) gives realistic emission speed for target height
  const emissionSpeed = Math.max(5, Math.min(20, Math.sqrt(2 * 9.81 * height)));
  
  // Cone spread: 0.2-0.35 radians (realistic fountain cone)
  const spread = 0.20 + Math.random() * 0.15;
  const theta = Math.random() * Math.PI * 2;
  const upAngle = spread * Math.random(); // angle from vertical
  
  // Velocity with ±10% natural variance
  const speedVar = 0.90 + Math.random() * 0.20;
  const speed = emissionSpeed * speedVar;
  
  // Lifetime: t ≈ 2*v*sin(angle)/g with drag, plus ±15% variance
  const baseLifetime = (2 * speed * Math.cos(upAngle)) / 9.81;
  const lifetimeVar = 0.85 + Math.random() * 0.30;
  const maxLife = Math.max(0.4, baseLifetime * lifetimeVar);
  
  return {
    x: 0, y: 0, z: 0,
    vx: Math.sin(upAngle) * Math.cos(theta) * speed,
    vy: Math.cos(upAngle) * speed,
    vz: Math.sin(upAngle) * Math.sin(theta) * speed,
    life: 0, maxLife, brightness: 1,
    decayRate: 2.0, windInfluence: 0.8,
  };
}

// ── Waterfall ───────────────────────────────────────────────────────

export function createWaterfallParticle(width: number, dropHeight: number): ParticleState {
  return {
    x: (Math.random() - 0.5) * width,
    y: 0, z: (Math.random() - 0.5) * 0.3,
    vx: (Math.random() - 0.5) * 0.5,
    vy: -0.5 - Math.random() * 1.5,
    vz: (Math.random() - 0.5) * 0.3,
    life: 0, maxLife: dropHeight / 2 + Math.random(), brightness: 1,
    decayRate: 0.6, windInfluence: 0.9,
  };
}

// ── Cake Timing ─────────────────────────────────────────────────────

export function getCakeShotTimes(
  totalDuration: number,
  shotCount: number,
  pattern: 'regular' | 'accelerating' | 'z-pattern' | 'fan' = 'regular'
): number[] {
  const times: number[] = [];
  for (let i = 0; i < shotCount; i++) {
    switch (pattern) {
      case 'accelerating':
        times.push(totalDuration * Math.pow(i / shotCount, 1.5));
        break;
      case 'fan':
        times.push(i * 0.08);
        break;
      case 'z-pattern':
      default:
        times.push((i / shotCount) * totalDuration);
    }
  }
  return times;
}

// ── Roman Candle Shot Angles ────────────────────────────────────────

export function getRomanCandleShotAngle(_shotIndex: number, _totalShots: number): number {
  return (Math.random() - 0.5) * 0.1;
}

// ── FFIC Real Product Data (Laudo-Calibrated) ───────────────────────

export interface RealProductSpec {
  name: string;
  caliber: string;
  caliberInches: number;
  tubeDimensions: { heightMM: number; outerDiaMM: number; innerDiaMM: number };
  effectChargeG: number;
  liftChargeG: number;
  burstChargeG: number;
  totalWeightG: number;
  fuseDelayMin: number;  // seconds
  fuseDelayMax: number;
  fuseDelayNominal: number;
  unNumber: string;
  classCode: string;
  productType: 'shell' | 'cake' | 'single_shot';
}

export const REAL_PRODUCT_DATA: Record<string, RealProductSpec> = {
  'shell_2.5_color_peony': {
    name: 'Bomba Aérea 2.5" Color Peony',
    caliber: '2.5"',
    caliberInches: 2.5,
    tubeDimensions: { heightMM: 85, outerDiaMM: 58, innerDiaMM: 50 },
    effectChargeG: 51.8,
    liftChargeG: 25.4,
    burstChargeG: 21.1,
    totalWeightG: 98.3,
    fuseDelayMin: 4.1,
    fuseDelayMax: 4.9,
    fuseDelayNominal: 4.5,
    unNumber: 'UN0335',
    classCode: '1.3G',
    productType: 'shell',
  },
  'single_shot_30mm_crackling': {
    name: 'Single Shot 30mm Ti Crackling Willow + Red Mine',
    caliber: '30mm',
    caliberInches: 1.18,
    tubeDimensions: { heightMM: 230, outerDiaMM: 38, innerDiaMM: 30 },
    effectChargeG: 28.4,
    liftChargeG: 6.92,
    burstChargeG: 0,
    totalWeightG: 35.32,
    fuseDelayMin: 5.0,
    fuseDelayMax: 6.9,
    fuseDelayNominal: 5.95,
    unNumber: 'UN0335',
    classCode: '1.3G',
    productType: 'single_shot',
  },
  'cake_20mm_300shot': {
    name: 'Cake 20mm 300-Shot',
    caliber: '20mm',
    caliberInches: 0.79,
    tubeDimensions: { heightMM: 180, outerDiaMM: 25, innerDiaMM: 20 },
    effectChargeG: 15.2,
    liftChargeG: 3.5,
    burstChargeG: 0,
    totalWeightG: 18.7,
    fuseDelayMin: 6.2,
    fuseDelayMax: 7.3,
    fuseDelayNominal: 6.75,
    unNumber: 'UN0335',
    classCode: '1.4G',
    productType: 'cake',
  },
};

// ── Gaussian Fuse Delay Jitter ──────────────────────────────────────

/** Box-Muller transform for Gaussian random */
function gaussianRandom(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Returns a fuse delay with realistic Gaussian jitter within measured range.
 * In a real show with 100 shells, no two explode at exactly the same time.
 */
export function fuseDelayWithJitter(
  nominalDelay: number,
  minDelay: number,
  maxDelay: number,
): number {
  const sigma = (maxDelay - minDelay) / 4; // 95% within range
  const jittered = nominalDelay + gaussianRandom() * sigma;
  return Math.max(minDelay, Math.min(maxDelay, jittered));
}

/**
 * Get calibrated fuse delay for a real product spec.
 */
export function getProductFuseDelay(productId: string): number {
  const spec = REAL_PRODUCT_DATA[productId];
  if (!spec) return 4.0; // generic fallback
  return fuseDelayWithJitter(spec.fuseDelayNominal, spec.fuseDelayMin, spec.fuseDelayMax);
}

/**
 * Get lift time calibrated with real charge weight data.
 * Uses lift charge mass to adjust velocity instead of purely ballistic formula.
 */
export function getCalibratedLiftTime(productId: string): number {
  const spec = REAL_PRODUCT_DATA[productId];
  if (!spec) return getLiftTime(2.5);
  
  // Real lift velocity estimated from charge weight: v0 ≈ k * sqrt(liftCharge / totalWeight) * base
  const chargeRatio = spec.liftChargeG / spec.totalWeightG;
  const baseVelocity = getMortarVelocity(spec.caliberInches);
  const adjustedV0 = baseVelocity * (0.7 + chargeRatio * 2.5); // calibrated scaling
  const breakH = getBreakHeight(spec.caliberInches);
  const discriminant = 1 - 2 * Math.abs(GRAVITY) * breakH / (adjustedV0 * adjustedV0);
  return adjustedV0 / Math.abs(GRAVITY) * (1 - Math.sqrt(Math.max(0, discriminant)));
}

export function getRealProduct(id: string): RealProductSpec | undefined {
  return REAL_PRODUCT_DATA[id];
}

export function getAllRealProducts(): Record<string, RealProductSpec> {
  return { ...REAL_PRODUCT_DATA };
}

// ── Formulation-Based Physics Modifiers ─────────────────────────────

export interface FormulationModifiers extends StepModifiers {
  dragOverride: number;
  velocityScale: number;
  sparkSizeScale: number;
  crackleEnabled: boolean;
  burnRateScale: number;
}

/**
 * Returns physics modifiers derived from chemical composition.
 * Ti = low drag/high velocity (hot metallic sparks fly fast).
 * Fe/C = high drag/long duration (charcoal streamers linger).
 * Bi = medium, with crackle micro-bursts.
 */
export function getFormulationModifiers(formulationId: string): FormulationModifiers | null {
  // Lazy import to avoid circular dependency
  let formulation: any;
  try {
    // We access formulation data via a simple lookup
    const formulationData: Record<string, { compounds: { element: string; percentage: number }[]; crackle: boolean; sparkSize: number; burnRate: number; trailDecay: number }> = {
      'purple_peony_2.5': { compounds: [{ element: 'CuO', percentage: 22 }, { element: 'KClO4', percentage: 16 }, { element: 'Sr(NO3)2', percentage: 12 }, { element: 'Al', percentage: 8 }], crackle: false, sparkSize: 1.0, burnRate: 2.4, trailDecay: 0.91 },
      'blue_peony_2.5': { compounds: [{ element: 'LAC', percentage: 50 }, { element: 'PVC', percentage: 8 }, { element: 'CuO', percentage: 15 }], crackle: false, sparkSize: 0.9, burnRate: 2.3, trailDecay: 0.89 },
      'crackling_willow_30mm': { compounds: [{ element: 'Ti', percentage: 10 }, { element: 'Al/Mg', percentage: 5 }, { element: 'Bi2O3', percentage: 18 }], crackle: true, sparkSize: 1.8, burnRate: 1.5, trailDecay: 0.95 },
      'red_mine_30mm': { compounds: [{ element: 'SrCO3', percentage: 25 }, { element: 'KClO4', percentage: 18 }, { element: 'Mg/Al', percentage: 6 }], crackle: false, sparkSize: 1.3, burnRate: 2.6, trailDecay: 0.92 },
      'gold_willow_2.5': { compounds: [{ element: 'Fe', percentage: 15 }, { element: 'C', percentage: 12 }, { element: 'KNO3', percentage: 20 }], crackle: false, sparkSize: 1.6, burnRate: 3.8, trailDecay: 0.82 },
      'brocade_crown_2.5': { compounds: [{ element: 'Bi', percentage: 20 }, { element: 'KClO4', percentage: 15 }, { element: 'Sb2S3', percentage: 10 }], crackle: true, sparkSize: 1.3, burnRate: 3.2, trailDecay: 0.84 },
      'cake_300_20mm': { compounds: [{ element: 'Mixed', percentage: 100 }], crackle: false, sparkSize: 0.8, burnRate: 2.0, trailDecay: 0.88 },
    };
    formulation = formulationData[formulationId];
  } catch { return null; }

  if (!formulation) return null;

  // Analyze dominant elements
  const tiPct = formulation.compounds.reduce((s: number, c: any) => c.element === 'Ti' ? s + c.percentage : s, 0);
  const fePct = formulation.compounds.reduce((s: number, c: any) => (c.element === 'Fe' || c.element === 'C') ? s + c.percentage : s, 0);
  const mgPct = formulation.compounds.reduce((s: number, c: any) => (c.element === 'Mg/Al' || c.element === 'Al/Mg' || c.element === 'Al') ? s + c.percentage : s, 0);

  // Ti = fast sparks, low drag
  // Fe/C = slow streamers, high drag
  // Mg/Al = medium, bright
  let dragOverride = STAR_DRAG;
  let velocityScale = 1.0;

  if (tiPct > 5) {
    dragOverride = STAR_DRAG * 0.6; // Ti sparks fly faster
    velocityScale = 1.3;
  } else if (fePct > 10) {
    dragOverride = STAR_DRAG * 1.4; // charcoal/iron lingers
    velocityScale = 0.75;
  } else if (mgPct > 5) {
    dragOverride = STAR_DRAG * 0.85;
    velocityScale = 1.1;
  }

  return {
    dragOverride,
    velocityScale,
    sparkSizeScale: formulation.sparkSize / 1.0,
    crackleEnabled: formulation.crackle,
    burnRateScale: 2.0 / formulation.burnRate, // normalize to baseline 2.0s
  };
}

// ── CO2 Jet ─────────────────────────────────────────────────────────

export function createCO2Particle(jetHeight: number, isHorizontal: boolean): ParticleState {
  const spread = 0.4;
  if (isHorizontal) {
    return {
      x: 0, y: (Math.random() - 0.5) * 0.5, z: 0,
      vx: jetHeight * (0.8 + Math.random() * 0.4),
      vy: (Math.random() - 0.5) * spread * 2,
      vz: (Math.random() - 0.5) * spread,
      life: 0, maxLife: 0.5 + Math.random() * 0.5, brightness: 1,
    };
  }
  return {
    x: (Math.random() - 0.5) * spread, y: 0, z: (Math.random() - 0.5) * spread,
    vx: (Math.random() - 0.5) * spread * 2,
    vy: jetHeight * (0.7 + Math.random() * 0.6),
    vz: (Math.random() - 0.5) * spread * 2,
    life: 0, maxLife: 0.4 + Math.random() * 0.6, brightness: 1,
  };
}

// ── Flame Projector ─────────────────────────────────────────────────

export function createFlameParticle(height: number): ParticleState {
  const spread = 0.3;
  return {
    x: (Math.random() - 0.5) * spread, y: 0, z: (Math.random() - 0.5) * spread,
    vx: (Math.random() - 0.5) * 2,
    vy: height * (0.5 + Math.random() * 0.5) + 3,
    vz: (Math.random() - 0.5) * 2,
    life: 0, maxLife: 0.3 + Math.random() * 0.4, brightness: 1,
  };
}

// ── Cold Spark / Sparkle Pot ────────────────────────────────────────

export function createColdSparkParticle(height: number): ParticleState {
  const angle = Math.random() * Math.PI * 2;
  const spread = 0.2;
  return {
    x: 0, y: 0, z: 0,
    vx: Math.cos(angle) * spread * height,
    vy: height * (0.6 + Math.random() * 0.8),
    vz: Math.sin(angle) * spread * height,
    life: 0, maxLife: 1.0 + Math.random() * 1.5, brightness: 1,
  };
}

// ── Laser Beam Calculation ──────────────────────────────────────────

export interface LaserBeam {
  origin: [number, number, number];
  direction: [number, number, number];
  color: string;
  width: number;
  length: number;
}

export function createLaserPattern(
  pattern: 'fan' | 'harp' | 'tunnel' | 'cone' | 'single',
  beamCount: number,
  color: string,
  time: number
): LaserBeam[] {
  const beams: LaserBeam[] = [];

  switch (pattern) {
    case 'fan':
      for (let i = 0; i < beamCount; i++) {
        const angle = ((i / beamCount) - 0.5) * Math.PI * 0.8;
        beams.push({ origin: [0, 0, 0], direction: [Math.sin(angle), Math.cos(angle) * 0.3 + 0.7, 0], color, width: 0.02, length: 100 });
      }
      break;
    case 'harp':
      for (let i = 0; i < beamCount; i++) {
        const x = ((i / beamCount) - 0.5) * 4;
        beams.push({ origin: [x, 0, 0], direction: [0, 1, 0], color, width: 0.015, length: 80 });
      }
      break;
    case 'tunnel':
      for (let i = 0; i < beamCount; i++) {
        const angle = (i / beamCount) * Math.PI * 2 + time;
        beams.push({ origin: [0, 0, 0], direction: [Math.cos(angle) * 0.3, 0.3, Math.sin(angle) * 0.3 + 0.7], color, width: 0.02, length: 60 });
      }
      break;
    case 'cone':
      for (let i = 0; i < beamCount; i++) {
        const angle = (i / beamCount) * Math.PI * 2 + time * 0.5;
        const tilt = 0.3 + Math.sin(time * 2 + i) * 0.1;
        beams.push({ origin: [0, 0, 0], direction: [Math.cos(angle) * tilt, 1 - tilt, Math.sin(angle) * tilt], color, width: 0.02, length: 100 });
      }
      break;
    default:
      beams.push({ origin: [0, 0, 0], direction: [Math.sin(time * 0.5) * 0.2, 0.9, Math.cos(time * 0.3) * 0.2], color, width: 0.03, length: 100 });
  }

  return beams;
}

// ── Risk Groups (Lockout System — Finale 3D) ────────────────────────

export type RiskGroup = 'A' | 'B' | 'C' | 'D' | 'E';

/**
 * Map caliber to risk group for lockout system.
 * A = small ground (≤2"), B = medium aerial (3-4"), C = large aerial (5-6"),
 * D = extra-large (8-10"), E = monster (12"+)
 */
export function getRiskGroup(caliberInches: number): RiskGroup {
  if (caliberInches <= 2) return 'A';
  if (caliberInches <= 4) return 'B';
  if (caliberInches <= 6) return 'C';
  if (caliberInches <= 10) return 'D';
  return 'E';
}

export const RISK_GROUP_LABELS: Record<RiskGroup, string> = {
  A: 'Ground ≤2"',
  B: 'Aerial 3-4"',
  C: 'Aerial 5-6"',
  D: 'Large 8-10"',
  E: 'Monster 12"+',
};

export const RISK_GROUP_COLORS: Record<RiskGroup, string> = {
  A: '#4CAF50',
  B: '#FFC107',
  C: '#FF9800',
  D: '#F44336',
  E: '#9C27B0',
};

// ── Windage Compensation (Finale 3D) ────────────────────────────────

export interface WindCompensation {
  headingOffset: number;  // degrees to adjust heading
  pitchOffset: number;    // degrees to adjust pitch
  driftX: number;         // estimated lateral drift in meters
  driftZ: number;         // estimated forward/back drift in meters
}

/**
 * Calculate wind compensation for a shell.
 * Wind pushes the shell during flight; compensation aims upwind.
 * 
 * @param caliberInches Shell caliber
 * @param windSpeedMs Wind speed in m/s
 * @param windDirDeg Wind direction in degrees (where it comes FROM)
 * @param headingDeg Current shell heading
 * @returns Suggested offset to aim into the wind
 */
export function calcWindCompensation(
  caliberInches: number,
  windSpeedMs: number,
  windDirDeg: number,
  headingDeg: number,
): WindCompensation {
  if (windSpeedMs < 0.5) {
    return { headingOffset: 0, pitchOffset: 0, driftX: 0, driftZ: 0 };
  }

  const flightTime = getLiftTime(caliberInches) + getStarLifetime(caliberInches) * 0.5;
  const height = getBreakHeight(caliberInches);
  
  // Wind drift ≈ wind_speed * flight_time * drag_factor
  // Heavier shells have less windage
  const dragFactor = 0.6 / Math.sqrt(caliberInches);
  const driftDistance = windSpeedMs * flightTime * dragFactor;

  // Wind direction: convert "from" to "towards" (add 180°)
  const windToRad = ((windDirDeg + 180) % 360) * (Math.PI / 180);
  const driftX = Math.sin(windToRad) * driftDistance;
  const driftZ = -Math.cos(windToRad) * driftDistance;

  // To compensate, aim opposite to drift
  const compensationAngle = Math.atan2(-driftX, driftZ) * (180 / Math.PI);
  const headingOffset = compensationAngle - headingDeg;

  // Pitch compensation: wind reduces effective height slightly
  const heightReduction = windSpeedMs * flightTime * 0.02;
  const pitchOffset = Math.atan2(heightReduction, height) * (180 / Math.PI) * 0.3;

  return {
    headingOffset: Math.round(headingOffset * 10) / 10,
    pitchOffset: Math.round(pitchOffset * 10) / 10,
    driftX: Math.round(driftX * 10) / 10,
    driftZ: Math.round(driftZ * 10) / 10,
  };
}
