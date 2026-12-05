import { describe, it, expect } from 'vitest';
import { visualGridStrength, visualGridColor, visualFogRange, bloomFinish, burstGlowActive, finishExposure, nightSkyColorAt, NIGHT_SKY, resolveRenderQuality, studioSmokeOpacity } from '../sceneFinish';
import { shellBurnSeconds } from '@/render/shells/shellBurnTime';

describe('sceneFinish — phone quality', () => {
  it('a phone gets the light post-processing, no shadows and no clouds', () => {
    const q = resolveRenderQuality({ viewportWidth: 390, deviceTier: 'high' });
    expect(q.isPhone).toBe(true);
    expect(q.postFx).toBe('lite');
    expect(q.shadows).toBe(false);
    expect(q.clouds).toBe(false);
    expect(q.dpr[1]).toBeLessThanOrEqual(1.25);
    expect(q.particleMultiplier).toBeLessThan(1);
  });

  it('a weak phone keeps the same single-layer glow with a reduced render budget', () => {
    const q = resolveRenderQuality({ viewportWidth: 360, deviceTier: 'low' });
    expect(q.tier).toBe('low');
    expect(q.postFx).toBe('lite');
    expect(q.bloomHalo).toBe(false);
    expect(q.shadows).toBe(false);
    expect(q.dpr).toEqual([1, 1]);
  });

  it('a strong desktop keeps full quality', () => {
    const q = resolveRenderQuality({ viewportWidth: 1440, deviceTier: 'high' });
    expect(q.postFx).toBe('full');
    expect(q.particleMultiplier).toBe(1);
    expect(q.shadows).toBe(true);
  });
});

describe('sceneFinish — night sky', () => {
  it('the sky stays far below every bloom threshold', () => {
    const minThreshold = bloomFinish(1.6, 1, 0).coreThreshold;
    for (const e of [-0.2, 0, 0.05, 0.3, 1]) {
      const c = nightSkyColorAt(e, 2, 1);
      expect(Math.max(...c)).toBeLessThanOrEqual(NIGHT_SKY.maxLinear);
      expect(Math.max(...c)).toBeLessThan(minThreshold / 10);
    }
  });

  it('the zenith is darker than the horizon', () => {
    const zen = nightSkyColorAt(1);
    const hor = nightSkyColorAt(0);
    expect(zen[2]).toBeLessThan(hor[2]);
  });
});

describe('sceneFinish — glow', () => {
  it('glow is nearly off with no bursts and grows with bursts', () => {
    const none = bloomFinish(1.6, 1, 0);
    const one = bloomFinish(1.6, 1, 1);
    expect(none.coreIntensity).toBeLessThan(one.coreIntensity / 5);
    expect(none.haloIntensity).toBe(0);
  });

  it('ten bursts are not ten times brighter than one', () => {
    const one = bloomFinish(1.6, 1, 1).coreIntensity;
    const ten = bloomFinish(1.6, 1, 10).coreIntensity;
    expect(ten / one).toBeLessThan(4);
  });

  it('a willow keeps its glow through the long burn instead of stopping at three seconds', () => {
    const burn = shellBurnSeconds({ caliber: 4, pattern: 'willow' });
    expect(burn).toBeGreaterThan(5);
    expect(burstGlowActive(5, burn)).toBe(true);
    expect(burstGlowActive(burn, burn)).toBe(false);
    expect(burstGlowActive(-0.01, burn)).toBe(false);
  });
});

describe('sceneFinish — brightness', () => {
  it('post-processing exposure matches three.js ACES (1/0.6) so phones and desktops look equally bright', () => {
    expect(finishExposure(0)).toBeCloseTo(1 / 0.6, 5);
  });
  it('+1 EV doubles the exposure', () => {
    expect(finishExposure(1)).toBeCloseTo(2 / 0.6, 5);
  });
});

describe('sceneFinish — invalid sky settings', () => {
  it('uses default sky inputs rather than passing NaN or Infinity to the renderer', () => {
    const expected = nightSkyColorAt(0, 1, 0.6);
    for (const invalid of [NaN, Infinity, -Infinity]) {
      expect(nightSkyColorAt(invalid, invalid, invalid)).toEqual(expected);
      expect(nightSkyColorAt(invalid, 1, 0.6)).toEqual(expected);
      expect(nightSkyColorAt(0, invalid, 0.6)).toEqual(expected);
      expect(nightSkyColorAt(0, 1, invalid)).toEqual(expected);
    }
  });
  it('keeps valid boundary settings clamped', () => {
    expect(nightSkyColorAt(10, 10, 10)).toEqual(nightSkyColorAt(1, 2, 1));
    expect(nightSkyColorAt(-10, -1, -1)).toEqual([0, 0, 0]);
  });
});

describe('sceneFinish — Studio smoke compositing', () => {
  it('reduces default display opacity while preserving slider response', () => {
    expect(studioSmokeOpacity(0.85)).toBeCloseTo(0.5525);
    expect(studioSmokeOpacity(0.5)).toBeLessThan(studioSmokeOpacity(0.85));
  });
  it('respects zero and clamps out-of-range values', () => {
    expect(studioSmokeOpacity(0)).toBe(0);
    expect(studioSmokeOpacity(-1)).toBe(0);
    expect(studioSmokeOpacity(2)).toBeCloseTo(0.65);
  });
  it('recovers from invalid settings', () => {
    for (const invalid of [NaN, Infinity, -Infinity]) {
      expect(studioSmokeOpacity(invalid)).toBe(studioSmokeOpacity(0.85));
    }
  });
});

 describe('sceneFinish — robust glow inputs', () => {
  it('keeps all post-processing values finite for invalid input', () => {
    for (const value of [NaN, Infinity, -Infinity, Number.MAX_VALUE, -1]) {
      expect(Object.values(bloomFinish(value, value, value)).every(Number.isFinite)).toBe(true);
    }
  });
});

describe('scene visual preferences', () => {
  it('clamps grid strength and handles invalid input', () => {
    expect([0, 0.5, 2, -1, NaN].map(visualGridStrength)).toEqual([0, 0.5, 1, 0, 0.25]);
  });
  it('accepts a hex grid color and falls back otherwise', () => {
    expect(visualGridColor('#a1b2c3')).toBe('#a1b2c3');
    expect(visualGridColor('invalid')).toBe('#424b56');
  });
  it('disables invalid or zero fog and keeps valid fog ranges ordered', () => {
    expect(visualFogRange(0, 1, 2)).toBeNull();
    expect(visualFogRange(NaN, 1, 2)).toBeNull();
    expect(visualFogRange(0.5, 10, 100)).toEqual({near:10, far:200});
    expect(visualFogRange(1, 50, 5)).toEqual({near:50, far:51});
    expect(Object.values(visualFogRange(1, NaN, Infinity)!).every(Number.isFinite)).toBe(true);
  });
});
