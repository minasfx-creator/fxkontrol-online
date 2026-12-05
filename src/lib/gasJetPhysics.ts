/**
 * gasJetPhysics — flame projectors and CO2 jets with the fountain engine's
 * closed-form model (linear drag towards the wind + a constant vertical
 * acceleration), so any particle can be evaluated at any time on the GPU and
 * scrubbing is exact.
 *
 *  - flame: burning fuel leaves the nozzle fast, slows within ~0.35 s and the
 *    hot gas keeps rising by buoyancy, turning from white-yellow to the
 *    flame colour, dark red and finally smoke;
 *  - CO2: a dense white plume that decelerates quickly, spreads and sinks a
 *    little (cold gas is heavier than air), then disperses with the wind.
 */

export interface GasJetProfile {
  /** Drag time constant (s). */
  tau: number;
  /** Constant vertical acceleration (m/s², + = buoyant). */
  accel: number;
  /** Time (s) at which the jet front should reach the nominal height. */
  frontTime: number;
  /** Particle lifetime range (s). */
  life: [number, number];
  /** Sideways spread as a fraction of the launch speed. */
  spread: number;
  /** How much a particle grows over its life (size multiplier at end). */
  growth: number;
  /** Seconds the effect stays visible after the valve closes. */
  tail: number;
}

export const FLAME_PROFILE: GasJetProfile = {
  tau: 0.35, accel: 3.5, frontTime: 0.6, life: [0.45, 1.05], spread: 0.1, growth: 3.2, tail: 1.6,
};

export const CO2_PROFILE: GasJetProfile = {
  tau: 0.22, accel: -1.5, frontTime: 0.45, life: [0.7, 1.8], spread: 0.14, growth: 4, tail: 2.2,
};

/** Height after `t` seconds for launch speed `v0` under the profile. */
export function gasHeightAt(v0: number, t: number, p: Pick<GasJetProfile, 'tau' | 'accel'>): number {
  const { tau, accel } = p;
  return accel * tau * t + (v0 - accel * tau) * tau * (1 - Math.exp(-t / tau));
}

/** Launch speed so the jet front reaches `height` metres at `frontTime`. */
export function gasLaunchSpeed(height: number, p: GasJetProfile): number {
  if (!(height > 0)) return 0;
  const { tau, accel, frontTime: T } = p;
  const e = tau * (1 - Math.exp(-T / tau));
  return (height - accel * tau * T) / e + accel * tau;
}

/** Visible span of a cue: valve open time plus the gas still in the air. */
export function gasJetSpan(duration: number, p: GasJetProfile): number {
  return Math.max(0.1, duration) + p.tail;
}
