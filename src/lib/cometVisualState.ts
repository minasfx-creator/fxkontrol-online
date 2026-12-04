import { clampBurstLabProgress } from './burstLabCalibration';

export type CometAppearance = 'compact' | 'glitter' | 'crackling' | 'color-changing';
export const COMET_APPEARANCES: CometAppearance[] = ['compact', 'glitter', 'crackling', 'color-changing'];

/** All presentation channels use simulation time, never wall time. */
export function cometEnvelope(progress: number, lifetime = 1) {
  const p = clampBurstLabProgress(progress);
  const burnEnd = Math.min(0.74, 0.64 * lifetime);
  const fadeStart = burnEnd * 0.65;
  const fade = Math.max(0, Math.min(1, (burnEnd - p) / (burnEnd - fadeStart)));
  return { emitting: p > 0 && p < burnEnd, head: fade * fade, burnEnd };
}

export function cometLightIntensity(progress: number, height: number, caliber: number, lifetime = 1) {
  const gate = Math.max(0, Math.min(1, (height - 3) / 15));
  return caliber * 0.14 * cometEnvelope(progress, lifetime).head * gate * gate;
}

export function seededCometRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}