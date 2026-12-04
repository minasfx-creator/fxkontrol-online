/**
 * pyroMotion — closed-form motion of a burning star, shared by the CPU (which
 * places crossette splits, shell breaks and mine apexes) and the GPU shader
 * (which draws every frame). Both evaluate the same formula, so a split on
 * the CPU happens exactly where the GPU star is.
 *
 * Model: linear drag towards the wind with time constant `tau`, plus gravity
 * scaled by `g` (g < 0 makes smoke rise):
 *
 *   dv/dt = (w - v) / tau + g·G     →   terminal velocity  vt = w + g·G·tau
 *   v(t)  = vt + (v0 - vt) e^(-t/tau)
 *   p(t)  = p0 + vt·t + (v0 - vt)·tau·(1 - e^(-t/tau))
 *
 * Linear drag is not the exact quadratic drag of a real star, but it keeps a
 * closed form — scrubbing the timeline is exact and frame-rate independent —
 * and with tau fitted per star type it reproduces burst size, hang time and
 * fall speed.
 */

export const G = 9.81;

export type Vec3 = [number, number, number];

/** Wind on the ground plane (m/s): +x east, +z south, like the scene. */
export interface Wind2 { x: number; z: number }

export const NO_WIND: Wind2 = { x: 0, z: 0 };

function terminal(tau: number, g: number, wind: Wind2): Vec3 {
  return [wind.x, -G * g * tau, wind.z];
}

/** Position after `t` seconds. */
export function positionAt(p0: Vec3, v0: Vec3, tau: number, g: number, wind: Wind2, t: number): Vec3 {
  const vt = terminal(tau, g, wind);
  const e = tau * (1 - Math.exp(-t / tau));
  return [
    p0[0] + vt[0] * t + (v0[0] - vt[0]) * e,
    p0[1] + vt[1] * t + (v0[1] - vt[1]) * e,
    p0[2] + vt[2] * t + (v0[2] - vt[2]) * e,
  ];
}

/** Velocity after `t` seconds. */
export function velocityAt(v0: Vec3, tau: number, g: number, wind: Wind2, t: number): Vec3 {
  const vt = terminal(tau, g, wind);
  const k = Math.exp(-t / tau);
  return [vt[0] + (v0[0] - vt[0]) * k, vt[1] + (v0[1] - vt[1]) * k, vt[2] + (v0[2] - vt[2]) * k];
}

/**
 * Launch velocity that carries a body from `from` to `to` in exactly `t`
 * seconds (a shell from the mortar to its break point at the prefire time).
 */
export function launchVelocity(from: Vec3, to: Vec3, tau: number, g: number, wind: Wind2, t: number): Vec3 {
  const vt = terminal(tau, g, wind);
  const e = tau * (1 - Math.exp(-t / tau));
  return [
    (to[0] - from[0] - vt[0] * t) / e + vt[0],
    (to[1] - from[1] - vt[1] * t) / e + vt[1],
    (to[2] - from[2] - vt[2] * t) / e + vt[2],
  ];
}

/** Highest point reached by a vertical launch at speed v0 (no wind). */
export function apexHeight(v0: number, tau: number, g = 1): number {
  const vt = G * g * tau;
  if (vt <= 0) return Infinity;
  // Time to apex: v(t)=0 → t = tau·ln(1 + v0/vt)
  const t = tau * Math.log(1 + v0 / vt);
  return -vt * t + (v0 + vt) * tau * (1 - Math.exp(-t / tau));
}

/** Vertical speed that reaches `height` (bisection on apexHeight). */
export function speedForApex(height: number, tau: number, g = 1): number {
  if (height <= 0) return 0;
  let lo = 0;
  let hi = 20;
  while (apexHeight(hi, tau, g) < height && hi < 5000) hi *= 2;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (apexHeight(mid, tau, g) < height) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Time to reach the apex of a vertical launch at speed v0. */
export function apexTime(v0: number, tau: number, g = 1): number {
  const vt = G * g * tau;
  return tau * Math.log(1 + v0 / Math.max(vt, 1e-6));
}

// ── Deterministic randomness ────────────────────────────────────────────

/** 32-bit hash of a string (FNV-1a). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small fast seeded PRNG (mulberry32): the same cue always looks the same. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gaussian sample (Box–Muller). */
export function gauss(r: () => number): number {
  const u = Math.max(1e-9, r());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}
