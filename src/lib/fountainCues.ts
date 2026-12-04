/**
 * fountainCues — resolve a water-fountain timeline cue into what the renderer
 * needs: nozzle kind, height, lean (servo start → commanded), sway, and how
 * long the cue stays visible after the pump stops.
 */
import type { Effect } from '@/data/effectLibrary';
import type { FountainKind } from '@/data/fountainEffects';
import type { Position, TimelineItem } from '@/types/projectTypes';
import { fountainTail } from './fountainPhysics';

export interface ResolvedFountainCue {
  kind: FountainKind;
  height: number;
  duration: number;
  lineHeading: number;
  leanFrom: number;
  leanTo: number;
  swingDeg: number;
  swingPeriod: number;
}

const VERTICAL: ReadonlySet<FountainKind> = new Set(['v', 'central']);

export function fountainKindOf(effect: Pick<Effect, 'pattern'>): FountainKind {
  const k = effect.pattern;
  return k === 'x' || k === 'central' || k === 'fan' || k === 'curtain' ? k : 'v';
}

/** Rest lean of a nozzle from its position pitch (90° = vertical; 82° → +8°). */
export function restLean(pos: Pick<Position, 'pitch'> | undefined): number {
  if (!pos || !Number.isFinite(pos.pitch)) return 0;
  return 90 - pos.pitch;
}

export function fountainCueDuration(effect: Pick<Effect, 'duration'>, item: Pick<TimelineItem, 'durationOverride'>): number {
  return Math.max(0.2, item.durationOverride ?? effect.duration);
}

export function fountainCueHeight(effect: Pick<Effect, 'heightMeters'>, item: Pick<TimelineItem, 'fountain'>): number {
  const scale = item.fountain?.heightScale ?? 1;
  return Math.max(0.5, (effect.heightMeters ?? 12) * Math.min(1.2, Math.max(0.05, scale)));
}

/** Total time a cue is on screen: pump time + water still falling afterwards. */
export function fountainCueSpan(effect: Pick<Effect, 'duration' | 'heightMeters'>, item: Pick<TimelineItem, 'durationOverride' | 'fountain'>): number {
  return fountainCueDuration(effect, item) + fountainTail(fountainCueHeight(effect, item));
}

/**
 * Where the servo starts: the lean commanded by the previous fountain cue on
 * the same nozzle, else the nozzle's rest angle.
 */
export function previousLean(
  items: readonly TimelineItem[],
  item: TimelineItem,
  fallback: number,
): number {
  if (!item.positionId) return fallback;
  let best: TimelineItem | undefined;
  for (const other of items) {
    if (other === item || other.positionId !== item.positionId) continue;
    if (other.fountain?.leanDeg === undefined) continue;
    if (other.startTime >= item.startTime) continue;
    if (!best || other.startTime > best.startTime) best = other;
  }
  return best?.fountain?.leanDeg ?? fallback;
}

export function resolveFountainCue(
  effect: Effect,
  item: TimelineItem,
  linked: Position | undefined,
  items: readonly TimelineItem[],
): ResolvedFountainCue {
  const kind = fountainKindOf(effect);
  const rest = restLean(linked);
  const vertical = VERTICAL.has(kind);
  const leanTo = vertical ? 0 : item.fountain?.leanDeg ?? rest;
  const leanFrom = vertical ? 0 : previousLean(items, item, rest);
  return {
    kind,
    height: fountainCueHeight(effect, item),
    duration: fountainCueDuration(effect, item),
    lineHeading: linked?.heading ?? 0,
    leanFrom,
    leanTo,
    swingDeg: vertical && kind !== 'central' ? 0 : item.fountain?.swingDeg ?? 0,
    swingPeriod: item.fountain?.swingPeriod ?? 0,
  };
}
