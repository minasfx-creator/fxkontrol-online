import { describe, expect, it } from 'vitest';
import { scenicRotationRadians, scenicRotationDegrees } from '../scenicRotation';

describe('imported scenic mesh Euler orientation', () => {
  it('retains all three axes instead of only yaw', () => {
    const r = scenicRotationRadians([30, 45, -60]);
    expect(r[0]).toBeCloseTo(Math.PI / 6);
    expect(r[1]).toBeCloseTo(Math.PI / 4);
    expect(r[2]).toBeCloseTo(-Math.PI / 3);
  });
  it('round trips signed rotations without losing axes', () => {
    const original: [number, number, number] = [-45, 120, 270];
    scenicRotationDegrees(scenicRotationRadians(original)).forEach((v, i) => expect(v).toBeCloseTo(original[i]));
  });
  it('does not inject nonfinite values into the visual scene', () => {
    expect(scenicRotationRadians([NaN, Infinity, -Infinity])).toEqual([0, 0, 0]);
  });
});
