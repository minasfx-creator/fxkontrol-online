/**
 * burstStarLook — per-pattern visual signature for aerial shell stars.
 *
 * Pure data-in/data-out. The shell shader reads three numbers:
 *  - stretch:  how long the star streaks along its screen-space velocity
 *              (Peony = short dots, Chrysanthemum = spark streaks, Willow = long drips)
 *  - coreHdr:  extra white-hot core energy at birth (fades with star radiance)
 *  - headBias: how much brighter the leading head is than the trailing streak
 *  - smokeBacklight: how strongly the break smoke is lit from behind
 */
import type { BurstPattern } from '@/lib/pyroPhysics';

export interface BurstStarLook {
  stretch: number;
  coreHdr: number;
  headBias: number;
  smokeBacklight: number;
}

const DEFAULT_LOOK: BurstStarLook = { stretch: 1.0, coreHdr: 1.0, headBias: 0.5, smokeBacklight: 1.0 };

const LOOKS: Partial<Record<BurstPattern, BurstStarLook>> = {
  peony:         { stretch: 1.0, coreHdr: 1.2, headBias: 0.35, smokeBacklight: 1.0 },
  sphere:        { stretch: 1.0, coreHdr: 1.2, headBias: 0.35, smokeBacklight: 1.0 },
  dahlia:        { stretch: 0.8, coreHdr: 1.4, headBias: 0.3, smokeBacklight: 1.1 },
  chrysanthemum: { stretch: 1.8, coreHdr: 1.1, headBias: 0.7, smokeBacklight: 1.1 },
  willow:        { stretch: 2.4, coreHdr: 0.6, headBias: 0.85, smokeBacklight: 1.4 },
  kamuro:        { stretch: 2.2, coreHdr: 0.6, headBias: 0.85, smokeBacklight: 1.4 },
  horsetail:     { stretch: 2.2, coreHdr: 0.7, headBias: 0.8, smokeBacklight: 1.2 },
  palm:          { stretch: 2.0, coreHdr: 0.9, headBias: 0.75, smokeBacklight: 1.2 },
};

export function burstStarLook(pattern: BurstPattern | string | undefined): BurstStarLook {
  return (pattern && LOOKS[pattern as BurstPattern]) || DEFAULT_LOOK;
}

/**
 * GLSL: streak coordinate. Keeps the long axis along `dir`, squeezes the
 * cross axis by `thin`, so a stretched star is a thin streak instead of a
 * bigger ball. Returns centered coords (-0.5..0.5) with x = along, y = across.
 */
export const GLSL_STREAK = `
vec2 fxkStreak(vec2 coord, vec2 dir, float thin) {
  vec2 c = coord - vec2(0.5);
  vec2 axis = normalize(dir + vec2(1e-5, 0.0));
  vec2 perp = vec2(-axis.y, axis.x);
  return vec2(dot(c, axis), dot(c, perp) * thin);
}
`;

/**
 * Henyey-Greenstein phase (normalised so isotropic = 1). Used for smoke that
 * sits between the camera and the burst: forward scattering makes it glow.
 */
export function henyeyGreenstein(cosTheta: number, g: number): number {
  const g2 = g * g;
  const denom = Math.pow(Math.max(1e-4, 1 + g2 - 2 * g * cosTheta), 1.5);
  return (1 - g2) / denom;
}

export const GLSL_HG_PHASE = `
float fxkHgPhase(float cosTheta, float g) {
  float g2 = g * g;
  return (1.0 - g2) / pow(max(1e-4, 1.0 + g2 - 2.0 * g * cosTheta), 1.5);
}
`;
