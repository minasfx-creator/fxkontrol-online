/**
 * shellBurnTime — one source for how long an aerial shell visibly burns.
 *
 * The editor's timeline window and FireworkBurst's star clock both read this,
 * so the burst plays 1:1 in real time. Before, the timeline used the generic
 * per-caliber star lifetime (≈2 s for 4") while willow/kamuro stars were
 * simulated over ≈6 s, which fast-forwarded the slow "majestic" burn.
 *
 * Reference: Macy's designer Gary Souza (NBC News 101) — a willow/kamuro has
 * a slow burn that can last up to 12 s; strobes flicker and hang in the sky.
 */

/** Fraction of the star lifetime that is actually shown (tail cut-off). */
export const SHELL_VISIBLE_FRACTION = 0.88;
/** Longest visible aerial burn, in seconds (willow/kamuro upper bound). */
export const SHELL_BURN_CAP_S = 12;

const PATTERN_LIFE_MULT: Record<string, number> = {
  willow: 3.0, kamuro: 3.0,
  palm: 1.6, brocade: 1.6,
  chrysanthemum: 1.2,
  salute: 0.45, dahlia: 0.35,
  dragon_egg: 1.8, multi_break: 1.4,
  time_rain: 4.0, falling_leaves: 3.5,
  glitter: 2.5, horsetail: 3.5,
  brocade_crown: 1.8, saturn: 1.3,
  coconut_tree: 2.8, spider_web: 1.6,
  strobe: 1.6,
};

/** Base star lifetime by caliber (inches), seconds. */
export function baseStarLife(caliberInches: number): number {
  const c = caliberInches;
  return c <= 3 ? 1.6 : c <= 4 ? 2.2 : c <= 5 ? 2.8
    : c <= 6 ? 3.5 : c <= 8 ? 4.5 : c <= 10 ? 6.0 : 7.5;
}

export interface ShellBurnInput {
  caliber: number;
  pattern?: string;
  /** Finale shell preset MaximumLifetime, when the effect uses one. */
  presetLifeMax?: number;
}

/** Star lifetime used by the simulation (seconds), already capped. */
export function shellStarLife({ caliber, pattern, presetLifeMax }: ShellBurnInput): number {
  const raw = presetLifeMax !== undefined
    ? Math.max(0.6, presetLifeMax)
    : baseStarLife(caliber) * (PATTERN_LIFE_MULT[pattern ?? ''] ?? 1);
  return Math.min(raw, SHELL_BURN_CAP_S / SHELL_VISIBLE_FRACTION);
}

/** Real-time seconds the burst is on screen after the break. */
export function shellBurnSeconds(input: ShellBurnInput): number {
  return shellStarLife(input) * SHELL_VISIBLE_FRACTION;
}

/** Inverse: star lifetime that makes the burst last `burnSeconds` in real time. */
export function starLifeFromBurn(burnSeconds: number): number {
  return Math.max(0.3, burnSeconds) / SHELL_VISIBLE_FRACTION;
}

/** Fade multiplier for the last 20% of the burn so stars die out instead of popping off. */
export function burnOutFade(progress: number): number {
  if (progress <= 0.8) return 1;
  const x = Math.max(0, Math.min(1, (1 - progress) / 0.2));
  return x * x * (3 - 2 * x);
}

/**
 * Strobe star brightness at simulation time `t` (seconds).
 * Hard on/off pulses at 7–14 Hz per star, ~22% duty, after a short steady
 * ignition. Uses simulation time so pause/scrub freezes the pattern.
 */
export function strobePulse(seed: number, phase01: number, t: number, starAge: number): number {
  if (starAge < 0.1) return 0.7;
  const hz = 7 + (Math.abs(Math.floor(seed)) % 71) / 10;
  const p = (t * hz + phase01) % 1;
  return p < 0.22 ? 2.4 : 0.03;
}

/**
 * Smiley pattern-shell star direction in the shell's face plane (x right, y up).
 * 55% face outline, 12% per eye, 21% smile arc. Returns unit-scale coordinates.
 */
export function smileyPoint(i: number, count: number, rand: () => number): { x: number; y: number } {
  const f = count > 1 ? i / count : 0;
  const j = () => (rand() - 0.5) * 0.04;
  if (f < 0.55) {
    const a = (f / 0.55) * Math.PI * 2;
    return { x: Math.cos(a) + j(), y: Math.sin(a) + j() };
  }
  if (f < 0.67) return { x: -0.36 + j() * 2, y: 0.3 + j() * 2 };
  if (f < 0.79) return { x: 0.36 + j() * 2, y: 0.3 + j() * 2 };
  const s = (f - 0.79) / 0.21;
  const a = Math.PI * (1.15 + s * 0.7); // ~207° → 333°, lower arc
  return { x: Math.cos(a) * 0.58 + j(), y: Math.sin(a) * 0.58 - 0.02 + j() };
}
