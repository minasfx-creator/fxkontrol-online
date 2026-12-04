/**
 * fountainPhysics — water-jet model for choreographed fountains.
 *
 * Calibrated from the Réveillon Pampulha simulation and the Geiser footage:
 *  - jet: pump pressure → launch speed, gravity, drag, break-up into droplets;
 *  - the pump does not reach height instantly: the response is modelled as a
 *    first-order ramp whose time constant is defined the way it is measured at
 *    rehearsal ("time from command until the jet reaches 90 % of its height");
 *  - tilting nozzles (X units) are servo driven with a slew limit (≤ 40°/s), so
 *    a change from −3° to −30° takes ≈ 0.7 s;
 *  - the underwater LED colours the column: bright and saturated at the base,
 *    fading with height; the LED itself switches instantly (no latency);
 *  - wind carries the fine spray downwind — the main risk next to pyro barges.
 *
 * Everything is closed form (linear drag), so the renderer can evaluate any
 * droplet at any time on the GPU and scrubbing the timeline is exact.
 */

export const G = 9.81;
/** Linear-drag time constant (s) of the coherent jet core. */
export const JET_TAU = 2.6;
/** Time constant of spray droplets after break-up: they slow fast and drift with the wind. */
export const SPRAY_TAU = 0.35;
/** Default pump response (s to 90 % height) used by the Pampulha simulation until rehearsal measures it. */
export const DEFAULT_PUMP_RAMP_S = 0.35;
/** Servo slew limit of the tilting X nozzles (deg/s). */
export const SERVO_RATE_DEG_S = 40;

/** Apex height reached by a vertical launch speed `vy` under linear drag. */
export function apexHeight(vy: number, tau = JET_TAU): number {
  if (vy <= 0) return 0;
  return tau * (vy - G * tau * Math.log(1 + vy / (G * tau)));
}

/** Time to apex for a vertical launch speed `vy`. */
export function apexTime(vy: number, tau = JET_TAU): number {
  if (vy <= 0) return 0;
  return tau * Math.log(1 + vy / (G * tau));
}

/** Height above the nozzle after `age` seconds (closed-form linear drag). */
export function heightAt(vy: number, age: number, tau = JET_TAU): number {
  return (vy + G * tau) * tau * (1 - Math.exp(-age / tau)) - G * tau * age;
}

/**
 * Horizontal travel after `age` seconds. With a constant wind `wind` (m/s, same
 * axis) the droplet relaxes towards the air speed instead of towards zero.
 */
export function horizontalAt(vh: number, age: number, tau = JET_TAU, wind = 0): number {
  return wind * age + (vh - wind) * tau * (1 - Math.exp(-age / tau));
}

/** Launch speed that makes a vertical jet top out at `height` metres. */
export function launchSpeedForHeight(height: number, tau = JET_TAU): number {
  if (!(height > 0)) return 0;
  let lo = 0;
  let hi = 10;
  while (apexHeight(hi, tau) < height && hi < 1e4) hi *= 2;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (apexHeight(mid, tau) < height) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Time for a droplet launched with vertical speed `vy` to fall back to the nozzle level. */
export function flightTime(vy: number, tau = JET_TAU): number {
  if (vy <= 0) return 0;
  let lo = apexTime(vy, tau);
  let hi = lo * 2 + 0.1;
  while (heightAt(vy, hi, tau) > 0 && hi < 600) hi *= 1.5;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (heightAt(vy, mid, tau) > 0) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}

/**
 * Rate constant κ of the pump response s(t) = 1 − e^(−κ·t/ramp), chosen so the
 * jet reaches exactly 90 % of its height after `ramp` seconds — the quantity
 * the crew films at rehearsal.
 */
export function pumpRateConstant(height: number, tau = JET_TAU): number {
  const full = launchSpeedForHeight(height, tau);
  if (full <= 0) return 3;
  const s90 = launchSpeedForHeight(height * 0.9, tau) / full;
  return -Math.log(1 - Math.min(0.999, s90));
}

/** Fraction of full launch speed `t` seconds after the pump was commanded on. */
export function pumpSpeedFraction(t: number, ramp: number, kappa: number): number {
  if (t <= 0) return 0;
  if (!(ramp > 0)) return 1;
  return 1 - Math.exp((-kappa * t) / ramp);
}

/** Jet height reached `t` seconds after the command, for a target height. */
export function jetHeightAfter(t: number, height: number, ramp = DEFAULT_PUMP_RAMP_S, tau = JET_TAU): number {
  const v = launchSpeedForHeight(height, tau);
  return apexHeight(v * pumpSpeedFraction(t, ramp, pumpRateConstant(height, tau)), tau);
}

/**
 * How early a cue must be commanded so the jet is at (90 % of) its height on
 * the beat. The LED colour needs no lead: it switches instantly.
 */
export function impactLeadTime(ramp = DEFAULT_PUMP_RAMP_S): number {
  return Math.max(0, ramp);
}

/** Servo-limited lean `t` seconds after a move from `from` to `to` (degrees). */
export function servoLean(t: number, from: number, to: number, rate = SERVO_RATE_DEG_S): number {
  const delta = to - from;
  if (t <= 0 || delta === 0) return t <= 0 ? from : to;
  const travel = Math.min(Math.abs(delta), rate * t);
  return from + Math.sign(delta) * travel;
}

/** Time the servo needs to move between two angles. */
export function servoTravelTime(from: number, to: number, rate = SERVO_RATE_DEG_S): number {
  return Math.abs(to - from) / rate;
}

export interface FountainMotion {
  /** Lean at the start of the cue (where the nozzle was). */
  leanFrom: number;
  /** Commanded lean (deg, + towards the line direction). */
  leanTo: number;
  /** Optional sway amplitude around the commanded lean (deg). */
  swingDeg?: number;
  /** Sway period (s). */
  swingPeriod?: number;
  servoRate?: number;
}

/** Nozzle lean (deg) at time `t` into the cue: servo move + optional sway. */
export function leanAt(t: number, m: FountainMotion): number {
  const base = servoLean(t, m.leanFrom, m.leanTo, m.servoRate ?? SERVO_RATE_DEG_S);
  const amp = m.swingDeg ?? 0;
  const period = m.swingPeriod ?? 0;
  if (amp === 0 || !(period > 0)) return base;
  return base + amp * Math.sin((2 * Math.PI * t) / period);
}

/** Peak sway rate (deg/s) — above the servo limit the real nozzle can't follow. */
export function swingPeakRate(amp: number, period: number): number {
  return period > 0 ? (2 * Math.PI * Math.abs(amp)) / period : Infinity;
}

/** LED light on the column: saturated at the base, fading with height (0..1 of jet height). */
export function ledBrightness(heightFraction: number): number {
  const h = Math.min(1, Math.max(0, heightFraction));
  return 0.22 + 0.78 * Math.pow(1 - h, 1.6);
}

/**
 * Wind vector on the ground plane, in the same convention as the pyro wind
 * field (core/engine/windField): the air moves towards (sin d, cos d), so
 * fountains and fireworks drift the same way.
 */
export function windVector(speed: number, directionDeg: number): { x: number; z: number } {
  const r = (directionDeg * Math.PI) / 180;
  return { x: Math.sin(r) * speed, z: Math.cos(r) * speed };
}

/** Unit vector of the line a rig runs along: heading 0 → +x, 90 → +z (as the position pins draw it). */
export function lineDirection(headingDeg: number): { x: number; z: number } {
  const r = (headingDeg * Math.PI) / 180;
  return { x: Math.cos(r), z: Math.sin(r) };
}

export interface SprayZone {
  /** Nozzle the spray comes from. */
  origin: { x: number; z: number };
  /** Unit vector pointing downwind (zero when calm). */
  downwind: { x: number; z: number };
  /** Reach of the wet spray downwind of the nozzle (m). */
  length: number;
  /** Half width of the wet zone (m). */
  halfWidth: number;
}

/**
 * Footprint on the water where the spray of a jet of `height` metres lands.
 * Wet droplets fall at ≈ G·SPRAY_TAU ≈ 3.4 m/s, so from the top of a 25 m jet
 * they stay airborne ≈ 7 s and drift `wind × 7 s` downwind.
 */
export function sprayZone(
  origin: { x: number; z: number },
  height: number,
  windSpeed: number,
  windDirectionDeg: number,
): SprayZone {
  const fallSpeed = G * SPRAY_TAU;
  const airborne = height / fallSpeed;
  const drift = Math.max(0, windSpeed) * airborne;
  const w = windVector(1, windDirectionDeg);
  const calm = windSpeed <= 0.05;
  return {
    origin,
    downwind: calm ? { x: 0, z: 0 } : w,
    length: drift + height * 0.25,
    halfWidth: height * 0.2 + drift * 0.25,
  };
}

/** True when `p` lies inside the wet spray zone (ellipse from the nozzle downwind). */
export function isInSprayZone(p: { x: number; z: number }, zone: SprayZone): boolean {
  const dx = p.x - zone.origin.x;
  const dz = p.z - zone.origin.z;
  const { x: ux, z: uz } = zone.downwind;
  if (ux === 0 && uz === 0) return Math.hypot(dx, dz) <= zone.length;
  const along = dx * ux + dz * uz;
  const across = -dx * uz + dz * ux;
  // Ellipse from just upwind of the nozzle (spray also falls around it) to `length` downwind.
  const a = (zone.length + zone.halfWidth) / 2;
  const c = along - (zone.length - zone.halfWidth) / 2;
  return (c * c) / (a * a) + (across * across) / (zone.halfWidth * zone.halfWidth) <= 1;
}

/**
 * How long a cue stays visible after the pump stops: water already in the air
 * keeps falling, and the broken-up spray hangs ≈ height / (G·SPRAY_TAU) seconds.
 */
export function fountainTail(height: number, tau = JET_TAU): number {
  if (!(height > 0)) return 0;
  return apexTime(launchSpeedForHeight(height, tau), tau) + height / (G * SPRAY_TAU) + 0.3;
}
