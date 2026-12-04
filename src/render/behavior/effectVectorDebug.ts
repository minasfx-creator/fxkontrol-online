/**
 * effectVectorDebug — singleton ring buffer of resolved effect vectors
 * published by renderers when the `r_behavior_map_debug` flag is ON.
 *
 * Pure data (no Three.js). Read by `<EffectVectorOverlay>` (R3F) for
 * visualization. TTL-based expiry keeps the ring self-pruning.
 */

export interface EffectVectorSample {
  id: string;
  /** World-space anchor (renderer group origin). */
  position: [number, number, number];
  /** Canonical PTS unit vector (before jitter). */
  canonical: [number, number, number];
  /** Resolved unit vector (after jitter/behavior). */
  resolved: [number, number, number];
  /** Family label (e.g. "comet", "mine"). */
  family: string;
  /** Enqueue timestamp (ms). */
  t: number;
}

const RING_MAX = 200;
const DEFAULT_TTL_MS = 1500;

const _ring: EffectVectorSample[] = [];
type Listener = (samples: EffectVectorSample[]) => void;
const _listeners = new Set<Listener>();
let _ttlMs = DEFAULT_TTL_MS;

function _prune(now: number) {
  while (_ring.length > 0 && now - _ring[0].t > _ttlMs) _ring.shift();
  while (_ring.length > RING_MAX) _ring.shift();
}

function _emit() {
  const snap = _ring.slice();
  _listeners.forEach((l) => {
    try {
      l(snap);
    } catch {
      /* listener errors don't propagate */
    }
  });
}

export const effectVectorDebug = {
  publish(sample: Omit<EffectVectorSample, 't'>): void {
    const now = Date.now();
    _prune(now);
    // Replace-in-place when the same id already exists so re-renders
    // don't inflate the ring and mid-frame unmounts can retract cleanly.
    const existing = _ring.findIndex((s) => s.id === sample.id);
    const enriched: EffectVectorSample = { ...sample, t: now };
    if (existing >= 0) _ring[existing] = enriched;
    else _ring.push(enriched);
    _emit();
  },

  retract(id: string): void {
    const idx = _ring.findIndex((s) => s.id === id);
    if (idx >= 0) {
      _ring.splice(idx, 1);
      _emit();
    }
  },

  list(): EffectVectorSample[] {
    _prune(Date.now());
    return _ring.slice();
  },

  subscribe(fn: Listener): () => void {
    _listeners.add(fn);
    fn(_ring.slice());
    return () => {
      _listeners.delete(fn);
    };
  },

  clear(): void {
    _ring.length = 0;
    _emit();
  },

  /**
   * Configure TTL (ms) for how long entries stay in the ring before pruning.
   * Useful when inspecting paused/slow-motion frames in dev tools.
   * Clamped to [50, 60000]. Returns the effective value.
   */
  setTtl(ms: number): number {
    const clamped = Math.max(50, Math.min(60_000, Math.floor(ms)));
    _ttlMs = clamped;
    return _ttlMs;
  },

  getTtl(): number {
    return _ttlMs;
  },

  resetTtl(): void {
    _ttlMs = DEFAULT_TTL_MS;
  },
};
