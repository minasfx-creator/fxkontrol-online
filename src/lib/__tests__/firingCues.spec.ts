import { describe, it, expect, vi } from 'vitest';
import type { TimelineItem, Position } from '@/types/projectTypes';

vi.mock('@/data/effectsLibraries/resolveEffect', () => ({
  findEffectById: (id: string) => {
    if (id === 'missing') return undefined;
    if (id === 'flame') return { id, name: 'Flame, red', type: 'sfx', partType: 'flame', duration: 2 };
    if (id === 'co2') return { id, name: 'CO2 jet', type: 'sfx', partType: 'sfx', duration: 2 };
    return { id, name: 'Shell 3", "gold", peony', type: 'firework', partType: 'shell', caliber: 3, duration: 3 };
  },
}));

import { buildFiringCues } from '@/lib/firingCues';
import { exportCobra, exportGFlame, exportGalaxis } from '@/lib/firingSystemExports';
import { getTypedPrefire } from '@/lib/pyroPhysics';

const item = (id: string, t: number, extra: Partial<TimelineItem> = {}): TimelineItem =>
  ({ id, effectId: 'shell', startTime: t, trackIndex: 0, position: { x: 0, y: 0, z: 0 }, ...extra } as TimelineItem);
const pos: Position[] = [{ id: 'P1', name: 'Rampa 1', type: 'pyro', x: 0, y: 0, z: 0, heading: 0, pitch: 90, roll: 0 } as unknown as Position];

describe('buildFiringCues', () => {
  it('uses wired addresses and gives the rest the next free pin', () => {
    const r = buildFiringCues([
      item('a', 1, { fireAddress: { module: 1, slat: 1, pin: 1 } }),
      item('b', 2),
      item('c', 3, { fireAddress: { module: 1, slat: 1, pin: 2 } }),
    ], pos, { pinsPerSlat: 18 });
    const byId = Object.fromEntries(r.cues.map(c => [c.itemId, `${c.module}/${c.modulePin}/${c.wired}`]));
    expect(byId).toEqual({ a: '1/1/true', b: '1/3/false', c: '1/2/true' });
    expect(r.errors).toBe(0);
  });

  it('numbers pins per module from slat + pin', () => {
    const r = buildFiringCues([item('a', 1, { fireAddress: { module: 2, slat: 3, pin: 4, pinsPerSlat: 8 } })], pos);
    expect(r.cues[0].modulePin).toBe(20);
  });

  it('flags one pin used at two different times as an error', () => {
    const r = buildFiringCues([
      item('a', 1, { fireAddress: { module: 1, slat: 1, pin: 5 } }),
      item('b', 4, { fireAddress: { module: 1, slat: 1, pin: 5 } }),
    ], pos);
    expect(r.errors).toBe(1);
  });

  it('reports cues whose effect is gone instead of dropping them', () => {
    const r = buildFiringCues([item('a', 1, { effectId: 'missing' })], pos);
    expect(r.errors).toBe(1);
    expect(r.cues).toHaveLength(0);
  });

  it('fires at the cue start and puts the effect one lift later, at the cue caliber', () => {
    const r = buildFiringCues([item('a', 10, { caliberOverride: 6 })], pos);
    const c = r.cues[0];
    expect(c.fireTime).toBe(10);
    expect(c.caliber).toBe(6);
    expect(c.prefire).toBeCloseTo(getTypedPrefire('shell', 6), 2);
    expect(c.effectTime).toBeCloseTo(10 + c.prefire, 3);
  });

  it('keeps flame and CO2 machines out of pyro scripts; flame systems get the flames', () => {
    const items = [item('s', 1), item('f', 2, { effectId: 'flame' }), item('k', 3, { effectId: 'co2' })];
    expect(buildFiringCues(items, pos).cues.map(c => c.itemId)).toEqual(['s']);
    expect(buildFiringCues(items, pos, { kinds: ['flame'] }).cues.map(c => c.itemId)).toEqual(['f']);
  });
});

describe('script exports', () => {
  it('quotes names that hold the separator or quotes', () => {
    const csv = exportCobra([item('a', 1)], pos);
    expect(csv.split('\n')[1]).toContain('"Shell 3"", ""gold"", peony"');
    expect(csv.split('\n')[1].split(',').slice(0, 3)).toEqual(['1', '1', '1']);
  });

  it('Galaxis numbers channels per module (not per slat)', () => {
    const items = Array.from({ length: 25 }, (_, i) => item(`x${i}`, i));
    const last = exportGalaxis(items, pos).split('\n').pop()!.split(';');
    expect(last.slice(1, 3)).toEqual(['1', '25']);
  });

  it('flame systems export flame cues', () => {
    const out = exportGFlame([item('s', 1), item('f', 2, { effectId: 'flame' })], pos).split('\n');
    expect(out).toHaveLength(2);
    expect(out[1].split(';')[5]).toBe('Flame, red');
  });
});
