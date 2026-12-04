import { describe, expect, it, vi } from 'vitest';

vi.mock('@/store/useProjectStore', () => ({ useProjectStore: { getState: () => ({}) } }));
vi.mock('@/data/effectLibrary', () => ({ EFFECT_LIBRARY: [] }));
vi.mock('@/data/effectLibraryMap', () => ({ getEffectById: () => undefined }));
vi.mock('@/render_ultra/fireworks/particleChemistry', () => ({ getCompound: () => ({}) }));

import { burstDelay, burstHeight, computeBurstScan } from '../sharedState';
import { getBreakHeight, getRocketApogee, getTypedPrefire } from '@/lib/pyroPhysics';

const shell = { id: 'shell', type: 'firework', color: '#ff0000', caliber: 4, partType: 'shell' };
const rocket = { id: 'rocket', type: 'firework', color: '#00ff00', caliber: 3, partType: 'rocket' };
const gerb = { id: 'gerb', type: 'firework', color: '#ffffff', caliber: 1, partType: 'gerb', heightMeters: 6 };
const light = { id: 'light', type: 'light', color: '#ffffff' };
type TestEffect = { id: string; type: string; color: string; caliber?: number; partType?: string; heightMeters?: number };
const effects: Record<string, TestEffect> = { shell, rocket, gerb, light };
const lookup = (id: string) => effects[id];

const item = (effectId: string, startTime: number, extra: Record<string, unknown> = {}) => ({
  effectId, startTime, position: { x: 1, y: 0, z: 2 }, ...extra,
});

describe('computeBurstScan', () => {
  const prefire = getTypedPrefire('shell', 4);

  it('times shell bursts at the break, not at launch', () => {
    expect(burstDelay(shell)).toBeCloseTo(prefire);
    const atLaunch = computeBurstScan([item('shell', 10)], [], 10.01, 10.0, lookup);
    expect(atLaunch.activeBursts).toBe(0);
    expect(atLaunch.freshBursts).toHaveLength(0);

    const atBreak = computeBurstScan([item('shell', 10)], [], 10 + prefire + 0.01, 10 + prefire - 0.01, lookup);
    expect(atBreak.activeBursts).toBe(1);
    expect(atBreak.freshBursts).toHaveLength(1);
    expect(atBreak.freshBursts[0].y).toBeCloseTo(getBreakHeight(4));
  });

  it('does not miss a break on a low-FPS frame', () => {
    const t = 10 + prefire;
    const scan = computeBurstScan([item('shell', 10)], [], t + 0.08, t - 0.02, lookup);
    expect(scan.freshBursts).toHaveLength(1);
  });

  it('fires each burst once and nothing new while paused', () => {
    const t = 10 + prefire;
    const next = computeBurstScan([item('shell', 10)], [], t + 0.03, t + 0.01, lookup);
    expect(next.freshBursts).toHaveLength(0);
    const paused = computeBurstScan([item('shell', 10)], [], t + 0.01, t + 0.01, lookup);
    expect(paused.freshBursts).toHaveLength(0);
    expect(paused.activeBursts).toBe(1);
  });

  it('uses the linked position and the effect height', () => {
    const positions = [{ id: 'p1', x: 50, y: 3, z: -7 }];
    const scan = computeBurstScan([item('gerb', 0, { positionId: 'p1' })], positions, 0.01, 0, lookup);
    expect(scan.freshBursts[0]).toMatchObject({ x: 50, y: 3 + 6, z: -7 });
  });

  it('lights rockets at their apogee and ignores non-firework cues', () => {
    expect(burstHeight(rocket)).toBeCloseTo(getRocketApogee(3));
    const scan = computeBurstScan([item('light', 0)], [], 0.01, 0, lookup);
    expect(scan.activeBursts).toBe(0);
  });

  it('falls back to a short window after a scrub', () => {
    const t = 10 + prefire;
    expect(computeBurstScan([item('shell', 10)], [], t + 0.02, 0, lookup).freshBursts).toHaveLength(1);
    expect(computeBurstScan([item('shell', 10)], [], t + 0.5, 0, lookup).freshBursts).toHaveLength(0);
  });
});
