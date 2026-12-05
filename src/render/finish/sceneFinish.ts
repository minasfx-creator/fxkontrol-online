/**
 * sceneFinish — the single place for the 3D "finish": night sky, glow (bloom),
 * highlight handling and per-device quality.
 *
 * Pure data-in/data-out (no React, no three.js) so the rules can be tested.
 * SkyCanvas, PostProcessing, the sky dome and the effect renderers only read
 * these numbers.
 */

// ── Night sky ────────────────────────────────────────────────────────────
/** Linear RGB. Kept far below the bloom threshold so the sky never glows. */
export const NIGHT_SKY = {
  zenith: [0.0012, 0.0016, 0.0040] as const,
  horizon: [0.0090, 0.0130, 0.0260] as const,
  /** Thin light-pollution band just above the horizon. */
  horizonBand: [0.0120, 0.0150, 0.0220] as const,
  /** Elevation (sin) where the gradient reaches the zenith colour. */
  gradientTop: 0.45,
  /** Hard ceiling for any sky pixel (linear) — well under every bloom threshold. */
  maxLinear: 0.05,
};

/** Night-time multiplier applied to the generic grass terrain. */
export const NIGHT_GROUND_LEVEL = 0.4;

export function nightSkyColorAt(
  elevationSin: number,
  skyBrightness = 1,
  horizonGlow = 0.6,
): [number, number, number] {
  // Invalid transient UI inputs must not propagate NaN into shader uniforms.
  const finite = (value: number, fallback: number) => Number.isFinite(value) ? value : fallback;
  const e = Math.max(-1, Math.min(1, finite(elevationSin, 0)));
  const t = Math.min(1, Math.max(0, e) / NIGHT_SKY.gradientTop);
  const smooth = t * t * (3 - 2 * t);
  const band = Math.exp(-Math.max(0, e) * 18) * Math.max(0, Math.min(1, finite(horizonGlow, 0.6)));
  const b = Math.max(0, Math.min(2, finite(skyBrightness, 1)));
  const out: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    const base = NIGHT_SKY.horizon[i] + (NIGHT_SKY.zenith[i] - NIGHT_SKY.horizon[i]) * smooth;
    out[i] = Math.min(NIGHT_SKY.maxLinear, (base + NIGHT_SKY.horizonBand[i] * band) * b);
  }
  return out;
}

// ── Stars ────────────────────────────────────────────────────────────────
export const STAR_FIELD = {
  baseCount: 15000,
  /** drei <Stars factor>: point size. Smaller = finer, more realistic pinpoints. */
  factor: 3.5,
  saturation: 0.12,
};

// ── Glow (bloom) ─────────────────────────────────────────────────────────
export interface BloomFinish {
  coreIntensity: number;
  coreThreshold: number;
  coreSmoothing: number;
  haloIntensity: number;
  haloThreshold: number;
  haloSmoothing: number;
}

/**
 * Bloom grows with burst energy (log curve, so 10 shells are not 10× brighter)
 * and the threshold rises during heavy volleys so only real flashes glow.
 * With no bursts the core bloom is nearly off: the night scene must not haze.
 */
export function bloomFinish(baseStrength: number, viewMul: number, activeBurstCount: number): BloomFinish {
  const bounded = (value: number, max: number) => Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
  const n = bounded(activeBurstCount, 100000);
  const s = bounded(baseStrength, 100) * bounded(viewMul, 100);
  const energy = Math.log2(1 + n * 0.6);
  return {
    coreIntensity: s * (0.02 + 0.22 * energy),
    coreThreshold: 1.6 + Math.min(n * 0.15, 1.2),
    coreSmoothing: 0.3,
    haloIntensity: s * 0.1 * energy,
    haloThreshold: 3.0 + Math.min(n * 0.25, 2.0),
    haloSmoothing: 0.4,
  };
}

/** A burst feeds glow from its break until its visible burn has finished. */
export function burstGlowActive(ageAfterBreak: number, burnSeconds: number): boolean {
  if (!Number.isFinite(ageAfterBreak) || !Number.isFinite(burnSeconds)) return false;
  return ageAfterBreak >= 0 && ageAfterBreak < Math.max(0, burnSeconds) * 0.95;
}

/** Highlights: keep firework colour; only the hottest pixels go towards white. */
export const HIGHLIGHT_FINISH = {
  /**
   * Exposure of the post-processing tone map. three.js' own ACES (used when
   * post-processing is off) pre-scales by 1/0.6; matching it keeps phones
   * without post-processing and desktops with it at the same brightness.
   */
  exposure: 1 / 0.6,
  desaturationIntensity: 0.35,
  desaturationThreshold: 4.0,
  desaturationCompression: 1.5,
  huePreserveStrength: 0.85,
};

/** Tone-map exposure including the user's EV compensation. */
export function finishExposure(evCompensation = 0): number {
  const ev = Number.isFinite(evCompensation) ? Math.max(-3, Math.min(3, evCompensation)) : 0;
  return HIGHLIGHT_FINISH.exposure * Math.pow(2, ev);
}

// ── Device quality ───────────────────────────────────────────────────────
export type DeviceTier = 'low' | 'medium' | 'high';
export type RenderQualityTier = 'low' | 'medium' | 'high';
export type PostFxLevel = 'none' | 'lite' | 'full';

export interface RenderQualityInput {
  viewportWidth: number;
  deviceTier: DeviceTier;
}

export interface RenderQualityProfile {
  tier: RenderQualityTier;
  isPhone: boolean;
  dpr: [number, number];
  antialias: boolean;
  shadows: boolean;
  postFx: PostFxLevel;
  /** Second, wide bloom layer. */
  bloomHalo: boolean;
  /** Volumetric cloud layer. */
  clouds: boolean;
  starCountMultiplier: number;
  /** Multiplies particle counts in shells and comets (1 = desktop). */
  particleMultiplier: number;
  smokeMultiplier: number;
  /** R3F `performance.min` — lowest automatic resolution scale. */
  performanceMin: number;
}

export const PHONE_MAX_WIDTH = 768;

export function resolveRenderQuality({ viewportWidth, deviceTier }: RenderQualityInput): RenderQualityProfile {
  const isPhone = viewportWidth > 0 && viewportWidth < PHONE_MAX_WIDTH;

  if (isPhone && deviceTier === 'low') {
    return {
      tier: 'low', isPhone, dpr: [1, 1], antialias: false, shadows: false,
      // Keep the single-layer glow: disabling it makes the same shell look
      // fundamentally different from the lab. All expensive passes stay off.
      postFx: 'lite', bloomHalo: false, clouds: false,
      starCountMultiplier: 0.2, particleMultiplier: 0.45, smokeMultiplier: 0.4, performanceMin: 0.35,
    };
  }
  if (isPhone) {
    return {
      tier: 'medium', isPhone, dpr: [1, 1.25], antialias: false, shadows: false,
      postFx: 'lite', bloomHalo: false, clouds: false,
      starCountMultiplier: 0.35, particleMultiplier: 0.6, smokeMultiplier: 0.5, performanceMin: 0.4,
    };
  }
  if (deviceTier !== 'high') {
    return {
      tier: 'medium', isPhone, dpr: [1, 1.5], antialias: true, shadows: true,
      postFx: 'full', bloomHalo: true, clouds: true,
      starCountMultiplier: 0.7, particleMultiplier: 0.85, smokeMultiplier: 0.75, performanceMin: 0.5,
    };
  }
  return {
    tier: 'high', isPhone, dpr: [1.5, 2], antialias: true, shadows: true,
    postFx: 'full', bloomHalo: true, clouds: true,
    starCountMultiplier: 1, particleMultiplier: 1, smokeMultiplier: 1, performanceMin: 0.5,
  };
}

/** Display-only opacity for atmospheric smoke in the Studio preview.
 *  Normalizes the existing scene slider; never changes emission, timing,
 *  geometry, physical parameters or any equipment state.
 */
export function studioSmokeOpacity(opacity: number): number {
  const value = Number.isFinite(opacity) ? opacity : 0.85;
  return 0.65 * Math.max(0, Math.min(1, value));
}

/** Rendering-only preferences. Never change scene or equipment coordinates. */
export function visualGridStrength(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.25;
}
export function visualGridColor(value: string): string {
  return /^#[0-9a-f]{6}$/i.test(value) ? value : '#424b56';
}
export function visualFogRange(density: number, near: number, far: number): { near: number; far: number } | null {
  if (!Number.isFinite(density) || density <= 0) return null;
  const n = Number.isFinite(near) ? Math.max(0, Math.min(1e7, near)) : 25000;
  const f = Number.isFinite(far) ? Math.max(0, Math.min(1e7, far)) : 300000;
  return { near: n, far: Math.max(n + 1, f / Math.max(0.1, Math.min(1, density))) };
}
