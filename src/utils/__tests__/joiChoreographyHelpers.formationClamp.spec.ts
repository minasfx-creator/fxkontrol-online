import { describe, it, expect } from 'vitest';
import { clampFormationToFleet } from '@/utils/joiChoreographyHelpers';

describe('clampFormationToFleet — IA não trava ao pedir mais drones que a frota', () => {
  it('pass-through when requested ≤ fleet', () => {
    const r = clampFormationToFleet(50, 100);
    expect(r).toEqual({ count: 50, clamped: false, dropped: 0, warning: null });
  });

  it('clamps + warns when requested > fleet', () => {
    const r = clampFormationToFleet(500, 100);
    expect(r.count).toBe(100);
    expect(r.clamped).toBe(true);
    expect(r.dropped).toBe(400);
    expect(r.warning).toMatch(/100 drones/);
    expect(r.warning).toMatch(/500/);
  });

  it('handles fleetSize = 0 gracefully', () => {
    const r = clampFormationToFleet(120, 0);
    expect(r.count).toBe(0);
    expect(r.clamped).toBe(true);
    expect(r.dropped).toBe(120);
    expect(r.warning).toMatch(/Frota indisponível/);
  });

  it('returns no warning when both are zero', () => {
    const r = clampFormationToFleet(0, 0);
    expect(r).toEqual({ count: 0, clamped: false, dropped: 0, warning: null });
  });

  it('floors fractional inputs', () => {
    const r = clampFormationToFleet(50.9, 30.7);
    expect(r.count).toBe(30);
    expect(r.dropped).toBe(20);
  });

  it('treats negatives as zero', () => {
    const r = clampFormationToFleet(-5, 100);
    expect(r.count).toBe(0);
    expect(r.clamped).toBe(false);
  });
});
