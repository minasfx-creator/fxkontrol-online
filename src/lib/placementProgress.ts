/**
 * placementProgress — light gamification for laying out positions.
 * Pure helpers so the wizard UI stays thin and the rules are testable.
 */

export interface PlacementMilestone {
  count: number;
  title: string;
  emoji: string;
}

export const PLACEMENT_MILESTONES: readonly PlacementMilestone[] = [
  { count: 1, title: 'Primeira posição!', emoji: '🎯' },
  { count: 5, title: 'Linha de frente montada', emoji: '🔥' },
  { count: 10, title: 'Show tomando forma', emoji: '🎆' },
  { count: 25, title: 'Campo de batalha pronto', emoji: '🏆' },
  { count: 50, title: 'Mestre pirotécnico', emoji: '👑' },
];

/** Window in which consecutive placements keep a combo going. */
export const COMBO_WINDOW_MS = 1800;

/** Milestone reached exactly at `count`, if any. */
export function milestoneAt(count: number): PlacementMilestone | null {
  return PLACEMENT_MILESTONES.find(m => m.count === count) ?? null;
}

/** Progress towards the next milestone, 0..1, plus the target count. */
export function progressToNextMilestone(count: number): { next: PlacementMilestone | null; ratio: number } {
  const next = PLACEMENT_MILESTONES.find(m => m.count > count) ?? null;
  if (!next) return { next: null, ratio: 1 };
  const prev = [...PLACEMENT_MILESTONES].reverse().find(m => m.count <= count);
  const base = prev?.count ?? 0;
  return { next, ratio: Math.max(0, Math.min(1, (count - base) / (next.count - base))) };
}

/** Combo length after a placement at `now`, given the previous placement time and combo. */
export function nextCombo(prevCombo: number, lastAt: number | null, now: number): number {
  if (lastAt == null || now - lastAt > COMBO_WINDOW_MS) return 1;
  return prevCombo + 1;
}
