import { describe, expect, it } from 'vitest';
import { COMBO_WINDOW_MS, milestoneAt, nextCombo, progressToNextMilestone } from '../placementProgress';

describe('placementProgress', () => {
  it('reports milestones only on the exact count', () => {
    expect(milestoneAt(1)?.title).toBe('Primeira posição!');
    expect(milestoneAt(2)).toBeNull();
    expect(milestoneAt(10)?.emoji).toBe('🎆');
  });

  it('computes progress between milestones', () => {
    expect(progressToNextMilestone(0)).toEqual({ next: expect.objectContaining({ count: 1 }), ratio: 0 });
    const mid = progressToNextMilestone(3);
    expect(mid.next?.count).toBe(5);
    expect(mid.ratio).toBeCloseTo(0.5);
    expect(progressToNextMilestone(80)).toEqual({ next: null, ratio: 1 });
  });

  it('keeps a combo inside the window and resets outside it', () => {
    expect(nextCombo(0, null, 1000)).toBe(1);
    expect(nextCombo(2, 1000, 1000 + COMBO_WINDOW_MS - 1)).toBe(3);
    expect(nextCombo(5, 1000, 1000 + COMBO_WINDOW_MS + 1)).toBe(1);
  });
});
