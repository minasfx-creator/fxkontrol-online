/**
 * Effect Vector Debug — singleton pub/sub registry for canonical/resolved
 * launch vectors per active effect. Read-only data, zero Three.js dep.
 *
 * Renderers (CometEffect, MineEffect, SaluteEffect, etc.) call `publish()`
 * whenever they (re)compute the resolved vector via resolveEffectVector.
 * The R3F overlay (`<EffectVectorOverlay>`) subscribes and renders
 * ArrowHelpers for canonical (cyan) + resolved (amber) vectors.
 *
 * Entries auto-expire after `TTL_MS` of no re-publish so dead effects
 * don't accumulate. Cap of 200 entries to bound memory.
 *
 * Gated by feature flag `r_behavior_map_debug` (default OFF — debug-only).
 */

import type { BehaviorKind } from './effectBehaviorMap';

export interface EffectVectorEntry {
  /** Unique key (usually instance id). */
  id: string;
  /** World position [x,y,z] of the effect launch point. */
  position: [number, number, number];
  /** Canonical PTS as authored (pan/tilt degrees). */
  canonical: { pan: number; tilt: number };
  /** Resolved unit vector after parent heading + jitter. */
  resolved: { x: number; y: number; z: number };
  /** Effect family + short label for overlay. */
  kind: BehaviorKind | string;
  label?: string;
  /** Last publish timestamp (ms, performance.now). */
  updatedAt: number;
}

const TTL_MS = 1500;
const MAX_ENTRIES = 200;

const entries = new Map<string, EffectVectorEntry>();
type Listener = () => void;
const listeners = new Set<Listener>();

function notify() {
  for (const fn of listeners) fn();
}

function pruneExpired(now: number) {
  for (const [id, e] of entries) {
    if (now - e.updatedAt > TTL_MS) entries.delete(id);
  }
  if (entries.size > MAX_ENTRIES) {
    // drop oldest first
    const sorted = Array.from(entries.entries()).sort(
      (a, b) => a[1].updatedAt - b[1].updatedAt,
    );
    const toDrop = sorted.slice(0, entries.size - MAX_ENTRIES);
    for (const [id] of toDrop) entries.delete(id);
  }
}

export function publishEffectVector(entry: Omit<EffectVectorEntry, 'updatedAt'>): void {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  entries.set(entry.id, { ...entry, updatedAt: now });
  pruneExpired(now);
  notify();
}

export function clearEffectVector(id: string): void {
  if (entries.delete(id)) notify();
}

export function snapshotEffectVectors(): EffectVectorEntry[] {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  pruneExpired(now);
  return Array.from(entries.values());
}

export function subscribeEffectVectors(fn: Listener): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Test helper — never call in production code. */
export function _resetEffectVectorDebug(): void {
  entries.clear();
  listeners.clear();
}
