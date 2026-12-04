import { describe, expect, it } from 'vitest';
import { isPlacementTap, placementMaxDistance, resolveGroundPlacement } from '../placementRaycast';

describe('resolveGroundPlacement', () => {
  it('returns the real ground hit for a downward ray', () => {
    const hit = resolveGroundPlacement({ x: 0, y: 10, z: 0 }, { x: 0, y: -1, z: 1 });
    expect(hit).toEqual({ x: 0, z: 10, clamped: false });
  });

  it('clamps a tap above the horizon instead of dropping it', () => {
    const hit = resolveGroundPlacement({ x: 0, y: 10, z: 0 }, { x: 0, y: 0.3, z: -1 }, 0, 100);
    expect(hit).toEqual({ x: 0, z: -100, clamped: true });
  });

  it('clamps a hit that lands beyond the maximum distance', () => {
    const hit = resolveGroundPlacement({ x: 0, y: 2, z: 0 }, { x: 1, y: -0.001, z: 0 }, 0, 100);
    expect(hit?.clamped).toBe(true);
    expect(hit?.x).toBe(100);
  });

  it('respects terrain elevation as the ground level', () => {
    const hit = resolveGroundPlacement({ x: 0, y: 30, z: 0 }, { x: 1, y: -1, z: 0 }, 20);
    expect(hit).toEqual({ x: 10, z: 0, clamped: false });
  });

  it('rejects a ray pointing straight up and non-finite input', () => {
    expect(resolveGroundPlacement({ x: 0, y: 5, z: 0 }, { x: 0, y: 1, z: 0 })).toBeNull();
    expect(resolveGroundPlacement({ x: NaN, y: 5, z: 0 }, { x: 0, y: -1, z: 0 })).toBeNull();
  });

  it('scales the maximum distance with camera height within bounds', () => {
    expect(placementMaxDistance(1)).toBe(80);
    expect(placementMaxDistance(10)).toBe(250);
    expect(placementMaxDistance(1000)).toBe(500);
  });
});

describe('isPlacementTap', () => {
  it('accepts a short stationary touch', () => {
    expect(isPlacementTap({ dx: 4, dy: 6, durationMs: 120, pointerType: 'touch', activePointers: 1 })).toBe(true);
  });
  it('rejects orbit drags, long presses and pinches', () => {
    expect(isPlacementTap({ dx: 40, dy: 0, durationMs: 120, pointerType: 'touch', activePointers: 1 })).toBe(false);
    expect(isPlacementTap({ dx: 0, dy: 0, durationMs: 900, pointerType: 'touch', activePointers: 1 })).toBe(false);
    expect(isPlacementTap({ dx: 0, dy: 0, durationMs: 100, pointerType: 'touch', activePointers: 2 })).toBe(false);
  });
  it('uses a tighter slop for the mouse', () => {
    expect(isPlacementTap({ dx: 8, dy: 0, durationMs: 100, pointerType: 'mouse', activePointers: 1 })).toBe(false);
  });
});

describe('camera views', () => {
  it('centres the placement and show views on the existing positions', async () => {
    const { placementCameraView, showCameraView } = await import('../placementRaycast');
    const pts = [{ x: 10, z: 0 }, { x: 30, z: 20 }];
    expect(placementCameraView(pts).target).toEqual([20, 0, 10]);
    expect(placementCameraView([]).target).toEqual([0, 0, 0]);
    const show = showCameraView(pts);
    expect(show.target[0]).toBe(20);
    // camera looks up so an 80 m break sits inside a 60° vertical FOV
    const [, cy, cz] = show.position;
    const [, ty, tz] = show.target;
    const pitch = Math.atan2(ty - cy, tz - cz === 0 ? 1 : Math.abs(cz - tz));
    const toBurst = Math.atan2(80 - cy, Math.abs(cz - tz));
    expect(toBurst - pitch).toBeLessThan((30 * Math.PI) / 180);
  });
});
