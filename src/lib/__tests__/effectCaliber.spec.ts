import { describe, it, expect } from 'vitest';
import { hasCaliber, withCaliber } from '../effectCaliber';
import { findEffectById } from '@/data/effectsLibraries/resolveEffect';
import type { Effect } from '@/data/effectLibrary';

const shell = findEffectById('mort-02')!; // Willow 4"

describe('withCaliber', () => {
  it('resizes a shell: caliber, height, safety distance and name', () => {
    const big = withCaliber(shell, 8);
    expect(big.caliber).toBe(8);
    expect(big.heightMeters!).toBeGreaterThan(shell.heightMeters!);
    expect(big.safetyDistance).toBe(shell.safetyDistance! * 2);
    expect(big.name).toBe('Willow 8"');
    const small = withCaliber(shell, 2);
    expect(small.heightMeters!).toBeLessThan(shell.heightMeters!);
  });

  it('is a no-op without override or at the same caliber', () => {
    expect(withCaliber(shell, undefined)).toBe(shell);
    expect(withCaliber(shell, 4)).toBe(shell);
  });

  it('scales ground and star effects linearly', () => {
    const mine: Effect = { id: 'm', name: 'Mine', category: 'mines', type: 'firework', color: '#fff', duration: 2, cost: 1, icon: '', partType: 'mine', caliber: 2, heightMeters: 20 };
    expect(withCaliber(mine, 4).heightMeters).toBe(40);
    expect(withCaliber(mine, 4).name).toBe('Mine 4"');
  });

  it('ignores effects that have no tube size', () => {
    const water = findEffectById('fonte-v-azul')!;
    expect(hasCaliber(water)).toBe(false);
    expect(withCaliber(water, 6)).toBe(water);
  });
});
