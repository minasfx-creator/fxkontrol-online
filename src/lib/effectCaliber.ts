/**
 * effectCaliber — per-cue caliber override.
 *
 * The effect library lets the user pick the shell size (2"…12") when adding a
 * cue. The choice used to go only into the cue note, so the render kept the
 * library's default size and height. `withCaliber` returns the effect as it
 * should fly at the chosen caliber: shells break at the caliber's height (the
 * renderer derives it from `caliber`), and every other effect scales its
 * height and safety distance with the size of the tube.
 */
import type { Effect } from '@/data/effectLibrary';
import { getBreakHeight, getLiftTime } from '@/lib/pyroPhysics';

/** Calibers offered in the UI (inches). */
export const CALIBER_OPTIONS = [2, 3, 4, 5, 6, 8, 10, 12] as const;

/** Part types whose size is set by a tube caliber. Water, lasers, lights, drones have none. */
const CALIBER_PART_TYPES = new Set([
  'shell', 'single_shot', 'rocket', 'cake', 'candle', 'comet', 'mine', 'girandola', 'fan',
]);
const BALLISTIC = new Set(['shell', 'single_shot', 'rocket']);
/** Part types whose prefire is the lift of a shell out of the tube. */
const LIFTED = new Set(['shell', 'single_shot', 'cake', 'candle']);

/** True when choosing a caliber makes sense for this effect. */
export function hasCaliber(effect: Pick<Effect, 'type' | 'partType' | 'caliber'>): boolean {
  if (effect.type !== 'firework' && effect.type !== 'sfx') return false;
  if (effect.partType) return CALIBER_PART_TYPES.has(effect.partType);
  return !!effect.caliber;
}

/** The effect re-sized to `caliber` inches; the same object when nothing changes. */
export function withCaliber<E extends Effect>(effect: E, caliber: number | undefined): E {
  if (!caliber || !(caliber > 0) || !hasCaliber(effect)) return effect;
  const from = effect.caliber && effect.caliber > 0 ? effect.caliber : 4;
  if (Math.abs(from - caliber) < 1e-6) return effect;
  const pt = effect.partType ?? 'shell';
  const heightRatio = BALLISTIC.has(pt) ? getBreakHeight(caliber) / getBreakHeight(from) : caliber / from;
  const fmt = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)}"`;
  return {
    ...effect,
    caliber,
    heightMeters: effect.heightMeters ? Math.round(effect.heightMeters * heightRatio) : effect.heightMeters,
    safetyDistance: effect.safetyDistance ? Math.round(effect.safetyDistance * (caliber / from)) : effect.safetyDistance,
    // A declared prefire is the lift of the default size: a bigger shell climbs
    // longer, and the firing script must fire it earlier by the same amount.
    prefire: effect.prefire && effect.prefire > 0 && LIFTED.has(pt)
      ? +(effect.prefire * getLiftTime(caliber) / getLiftTime(from)).toFixed(3)
      : effect.prefire,
    name: /\d+(\.\d+)?"/.test(effect.name) ? effect.name.replace(/\d+(\.\d+)?"/, fmt(caliber)) : `${effect.name} ${fmt(caliber)}`,
  };
}
