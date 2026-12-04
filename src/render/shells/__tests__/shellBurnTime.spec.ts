import { describe, it, expect } from 'vitest';
import {
  shellBurnSeconds, shellStarLife, starLifeFromBurn, burnOutFade, strobePulse, smileyPoint, SHELL_BURN_CAP_S,
} from '../shellBurnTime';

describe('shellBurnTime', () => {
  it('willow never burns longer than 12 s, even at 12"', () => {
    expect(SHELL_BURN_CAP_S).toBe(12);
    expect(shellBurnSeconds({ caliber: 12, pattern: 'willow' })).toBeCloseTo(12, 5);
    expect(shellBurnSeconds({ caliber: 10, pattern: 'kamuro' })).toBeCloseTo(12, 5);
  });

  it('willow is a slow burn: 6" lasts over 9 s, peony 6" about 3 s', () => {
    expect(shellBurnSeconds({ caliber: 6, pattern: 'willow' })).toBeGreaterThan(9);
    expect(shellBurnSeconds({ caliber: 6, pattern: 'peony' })).toBeCloseTo(3.08, 2);
  });

  it('timeline window and star clock are the same number (1:1 real time)', () => {
    const burn = shellBurnSeconds({ caliber: 4, pattern: 'willow' });
    expect(starLifeFromBurn(burn)).toBeCloseTo(shellStarLife({ caliber: 4, pattern: 'willow' }), 6);
  });

  it('strobe hangs longer than a peony of the same caliber', () => {
    expect(shellBurnSeconds({ caliber: 4, pattern: 'strobe' }))
      .toBeGreaterThan(shellBurnSeconds({ caliber: 4, pattern: 'peony' }));
  });

  it('stars fade out over the last 20% instead of popping off', () => {
    expect(burnOutFade(0.5)).toBe(1);
    expect(burnOutFade(0.9)).toBeCloseTo(0.5, 5);
    expect(burnOutFade(1)).toBe(0);
  });

  it('strobe stars are either bright or near dark after ignition', () => {
    const vals = new Set<number>();
    for (let k = 0; k < 200; k++) vals.add(strobePulse(42, 0.3, k * 0.007, 0.5));
    expect([...vals].sort()).toEqual([0.03, 2.4]);
  });

  it('smiley has two eyes above the center and a smile below it', () => {
    const rand = () => 0.5;
    const n = 100;
    const pts = Array.from({ length: n }, (_, i) => smileyPoint(i, n, rand));
    const eyes = pts.slice(55, 79);
    const smile = pts.slice(79);
    expect(eyes.every(p => p.y > 0.2)).toBe(true);
    expect(eyes.filter(p => p.x < 0).length).toBe(12);
    expect(smile.every(p => p.y < -0.2)).toBe(true);
  });
});
