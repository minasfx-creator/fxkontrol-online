import { describe, it, expect } from 'vitest';
import { FOUNTAIN_PATTERNS, generateFountainPattern, pampulhaRigPositions, sprayRisks } from '../fountainShow';
import { findEffectById } from '@/data/effectsLibraries/resolveEffect';
import type { Position } from '@/types/projectTypes';

const rig = pampulhaRigPositions();
const byId = (id: string) => rig.find(p => p.id === id)!;

describe('pampulhaRigPositions', () => {
  it('builds the 19-nozzle Geiser rig', () => {
    expect(rig).toHaveLength(19);
    expect(rig.filter(p => p.fountain?.kind === 'v')).toHaveLength(6);
    expect(rig.filter(p => p.fountain?.kind === 'x')).toHaveLength(12);
    expect(byId('fonte-C').fountain).toMatchObject({ kind: 'central', maxHeight: 25 });
    expect(byId('fonte-F01').x).toBeCloseTo(-51.7);
    expect(new Set(rig.map(p => p.id)).size).toBe(19);
  });

  it('rests X pairs crossed 8° towards each other and V vertical', () => {
    // F02 (x −47.0) and F03 (x −45.8): F02 leans towards +x
    expect(90 - byId('fonte-F02').pitch).toBe(8);
    expect(90 - byId('fonte-F03').pitch).toBe(-8);
    expect(byId('fonte-F01').pitch).toBe(90);
  });

  it('follows the requested origin and heading', () => {
    const turned = pampulhaRigPositions({ origin: { x: 100, z: 50 }, headingDeg: 90, y: 2 });
    const f10 = turned.find(p => p.id === 'fonte-F10')!;
    expect(f10.x).toBeCloseTo(100);
    expect(f10.z).toBeCloseTo(101.7);
    expect(f10.y).toBe(2);
  });
});

describe('generateFountainPattern', () => {
  const base = { startTime: 10, duration: 8, color: 'azul' as const };

  it('every pattern produces cues with real effects', () => {
    for (const p of FOUNTAIN_PATTERNS) {
      const items = generateFountainPattern(rig, { ...base, pattern: p.id });
      expect(items.length, p.id).toBeGreaterThan(0);
      for (const it of items) {
        expect(findEffectById(it.effectId), it.effectId).toBeTruthy();
        expect(it.positionId).toMatch(/^fonte-/);
        expect(it.durationOverride).toBeGreaterThan(0);
        expect(it.startTime).toBeGreaterThanOrEqual(10);
      }
    }
  });

  it('cheio fires all 19 nozzles at full height', () => {
    const items = generateFountainPattern(rig, { ...base, pattern: 'cheio' });
    expect(items).toHaveLength(19);
    const central = items.find(i => i.positionId === 'fonte-C')!;
    expect(central.fountain?.heightScale).toBe(1);
  });

  it('escada climbs from the ends to the centre 0.45 s per unit', () => {
    const items = generateFountainPattern(rig, { ...base, pattern: 'escada' });
    const at = (id: string) => items.find(i => i.positionId === id)!.startTime;
    expect(at('fonte-F01')).toBeCloseTo(10);
    expect(at('fonte-F04')).toBeCloseTo(10.9);
    expect(at('fonte-C')).toBeGreaterThan(at('fonte-F09'));
  });

  it('latency compensation commands the pump earlier', () => {
    const plain = generateFountainPattern(rig, { ...base, pattern: 'cheio' });
    const early = generateFountainPattern(rig, { ...base, pattern: 'cheio', compensateLatency: true, pumpRampS: 1.5 });
    expect(early[0].startTime).toBeCloseTo(plain[0].startTime - 1.5);
  });

  it('bandeira paints V white and the central red at 20 m', () => {
    const items = generateFountainPattern(rig, { ...base, pattern: 'bandeira' });
    expect(items.find(i => i.positionId === 'fonte-F01')!.effectId).toBe('fonte-v-branco');
    const c = items.find(i => i.positionId === 'fonte-C')!;
    expect(c.effectId).toBe('fonte-central-vermelho');
    expect(c.fountain!.heightScale! * 25).toBeCloseTo(20);
  });

  it('arcos open the X nozzles outwards', () => {
    const items = generateFountainPattern(rig, { ...base, pattern: 'arcos' });
    expect(items.find(i => i.positionId === 'fonte-F02')!.fountain!.leanDeg).toBe(-24);
    expect(items.find(i => i.positionId === 'fonte-F12')!.fountain!.leanDeg).toBe(24);
    expect(items.some(i => i.positionId === 'fonte-F01')).toBe(false);
  });

  it('returns nothing without fountain positions', () => {
    expect(generateFountainPattern([], { ...base, pattern: 'cheio' })).toEqual([]);
  });
});

describe('sprayRisks', () => {
  const barge: Position = { id: 'p3', name: 'P3', type: 'pyro', x: 0, y: 0, z: 30, heading: 0, pitch: 90, roll: 0, color: '#f00' };

  it('flags a barge downwind of the central jet', () => {
    // engine wind convention: direction 0° blows towards +z
    expect(sprayRisks([...rig, barge], 4, 0).map(r => r.target)).toEqual(['P3']);
  });

  it('is clear when the wind blows the other way', () => {
    expect(sprayRisks([...rig, barge], 4, 180)).toEqual([]);
  });
});
