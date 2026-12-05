import { describe, it, expect } from 'vitest';
import { centroid, isFiniteUpdate, normalizeHeading, rotateGroupY, translateGroup, type GroupPoint } from '../groupTransform';

const pt = (id: string, x: number, z: number, heading = 0): GroupPoint => ({ id, x, y: 0, z, heading, pitch: 0 });

describe('group transform', () => {
  const rack = [pt('a', 10, 0, 0), pt('b', 20, 0, 15), pt('c', 30, 0, -15)];

  it('centres on the selection', () => {
    expect(centroid(rack)).toEqual({ x: 20, y: 0, z: 0 });
  });

  it('moves every position by the same offset', () => {
    const out = translateGroup(rack, 5, 0, -2.5);
    expect(out.map(u => [u.x, u.z])).toEqual([[15, -2.5], [25, -2.5], [35, -2.5]]);
  });

  it('turns positions about the centre and turns their headings with them', () => {
    const out = rotateGroupY(rack, { x: 20, z: 0 }, 90);
    // three.js rotation.y of +90°: +X goes to -Z.
    expect(out[0]).toMatchObject({ x: 20, z: 10, heading: 90 });
    expect(out[2]).toMatchObject({ x: 20, z: -10, heading: 75 });
    // the fan between tubes is kept
    expect((out[1].heading as number) - (out[0].heading as number)).toBeCloseTo(15, 6);
  });

  it('a full turn brings everything back', () => {
    const out = rotateGroupY(rack, { x: 20, z: 0 }, 360);
    out.forEach((u, i) => {
      expect(u.x).toBeCloseTo(rack[i].x, 6);
      expect(u.z).toBeCloseTo(rack[i].z, 6);
    });
  });

  it('refuses non-finite input', () => {
    expect(translateGroup(rack, NaN, 0, 0)).toEqual([]);
    expect(rotateGroupY(rack, { x: 0, z: 0 }, Infinity)).toEqual([]);
    expect(isFiniteUpdate({ id: 'a', x: 1, heading: NaN })).toBe(false);
    expect(isFiniteUpdate({ id: 'a', x: 1, z: 2 })).toBe(true);
  });

  it('keeps headings in [-180, 180)', () => {
    expect(normalizeHeading(190)).toBe(-170);
    expect(normalizeHeading(-190)).toBe(170);
    expect(normalizeHeading(180)).toBe(-180);
  });
});
