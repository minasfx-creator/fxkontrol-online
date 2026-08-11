import { describe, it, expect } from 'vitest';
import {
  createShL1,
  rankBursts,
  accumulateBurstSH,
  relaxSH,
  burstLuminance,
  shAmbientEnergy,
  type ProbeBurstSample,
} from '../burstLightProbe';

const mk = (o: Partial<ProbeBurstSample>): ProbeBurstSample => ({
  x: 0, y: 100, z: 0, r: 1, g: 1, b: 1, intensity: 1, ...o,
});

describe('burstLightProbe', () => {
  it('ranks bursts by weighted luminance', () => {
    const dim = mk({ r: 0.1, g: 0.1, b: 0.1, intensity: 0.2 });
    const bright = mk({ r: 1, g: 1, b: 1, intensity: 3 });
    const mid = mk({ r: 0, g: 1, b: 0, intensity: 1 });
    const ranked = rankBursts([dim, bright, mid], 2);
    expect(ranked[0]).toBe(bright);
    expect(ranked[1]).toBe(mid);
    expect(burstLuminance(dim)).toBeLessThan(burstLuminance(mid));
  });

  it('returns empty for topN <= 0 and does not mutate input', () => {
    const list = [mk({}), mk({ intensity: 5 })];
    const copy = [...list];
    expect(rankBursts(list, 0)).toHaveLength(0);
    rankBursts(list, 2);
    expect(list).toEqual(copy);
  });

  it('encodes direction in the L1 band', () => {
    const sh = accumulateBurstSH([mk({ x: 0, y: 100, z: 0 })], createShL1());
    // Y band (index 3..5) positive for a burst overhead; Z/X bands ~0
    expect(sh[3]).toBeGreaterThan(0);
    expect(Math.abs(sh[6])).toBeLessThan(1e-6);
    expect(Math.abs(sh[9])).toBeLessThan(1e-6);
  });

  it('cancels opposite bursts in L1 but keeps ambient term', () => {
    const sh = accumulateBurstSH(
      [mk({ x: 100, y: 0, z: 0 }), mk({ x: -100, y: 0, z: 0 })],
      createShL1()
    );
    expect(Math.abs(sh[9])).toBeLessThan(1e-6);
    expect(shAmbientEnergy(sh)).toBeGreaterThan(0);
  });

  it('ignores zero/negative intensity bursts', () => {
    const sh = accumulateBurstSH([mk({ intensity: 0 }), mk({ intensity: -2 })], createShL1());
    expect(shAmbientEnergy(sh)).toBe(0);
  });

  it('relaxes toward target and is framerate-independent-ish', () => {
    const target = accumulateBurstSH([mk({ intensity: 2 })], createShL1());
    const a = createShL1();
    relaxSH(a, target, 0.12); // one half-life
    expect(a[0]).toBeCloseTo(target[0] * 0.5, 5);

    const b = createShL1();
    relaxSH(b, target, 0.06);
    relaxSH(b, target, 0.06);
    expect(b[0]).toBeCloseTo(a[0], 5);
  });
});
