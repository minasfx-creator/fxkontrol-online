import { describe, it, expect, beforeAll } from 'vitest';
import {
  resolveAdjustments,
  resolvePartAdjustment,
  type AdjustmentMultipliers,
} from '../vdlRenderBridge';
import { toTypedAdjustments } from '@/lib/vdlAdjustments';
import { enable } from '@/lib/featureFlags';

beforeAll(() => {
  enable('r_vdl_adjustments');
  enable('r_vdl_render_bridge_v1');
});

const from = (terms: string[]) =>
  resolveAdjustments({ typedAdjustments: toTypedAdjustments(terms) });

describe('resolveAdjustments — typed per-property axes', () => {
  it('routes trail adjectives to dedicated fields (not just size/brightness)', () => {
    const m = from(['bright trail', 'long trail', 'thick']);
    expect(m.trailBrightness).toBeGreaterThan(1);
    expect(m.trailLength).toBeGreaterThan(1);
    expect(m.trailThickness).toBeGreaterThan(1);
    // Aggregate axes get a *hint*, not the full nudge
    expect(m.brightness).toBeLessThan(m.trailBrightness);
    expect(m.lifetime).toBeLessThan(m.trailLength);
    expect(m.size).toBeLessThan(m.trailThickness);
  });

  it('tipBrightness is separate from generic brightness', () => {
    const m = from(['bright tip']);
    expect(m.tipBrightness).toBeGreaterThan(1);
    expect(m.brightness).toBeLessThan(m.tipBrightness);
  });

  it('dense/sparse writes stars axis (particle count)', () => {
    const dense = from(['very dense']);
    const sparse = from(['very sparse']);
    expect(dense.stars).toBeGreaterThan(1.3);
    expect(sparse.stars).toBeLessThan(0.85);
  });

  it('ragged vs uniform → break-uniformity axis', () => {
    const ragged = from(['ragged']);
    const uniform = from(['uniform']);
    expect(ragged.uniformity).toBeGreaterThan(1);
    expect(uniform.uniformity).toBeLessThan(1);
  });

  it('high/low → height axis (cake HTM / apex)', () => {
    const high = from(['high']);
    const low = from(['low']);
    expect(high.height).toBeGreaterThan(1);
    expect(low.height).toBeLessThan(1);
  });

  it('droopy → dedicated hang-time axis', () => {
    const m = from(['very droopy']);
    expect(m.droopy).toBeGreaterThan(1.3);
    expect(m.lifetime).toBeGreaterThan(1); // gentle aggregate hint
  });

  it('neutral input returns 1.0 across every typed field', () => {
    const m = from([]);
    const fields: (keyof AdjustmentMultipliers)[] = [
      'spread', 'speed', 'lifetime', 'brightness', 'size',
      'stars', 'height', 'trailBrightness', 'trailLength',
      'trailThickness', 'tipBrightness', 'droopy', 'uniformity',
    ];
    for (const f of fields) expect(m[f]).toBe(1);
  });
});

describe('resolvePartAdjustment — per-part composition', () => {
  it('tail part composes brightness × trailBrightness and lifetime × trailLength × droopy', () => {
    const m = from(['bright trail', 'long trail', 'droopy']);
    const tail = resolvePartAdjustment(m, 'tail');
    expect(tail.brightness).toBeGreaterThan(m.brightness);
    expect(tail.brightness).toBeCloseTo(m.brightness * m.trailBrightness, 5);
    expect(tail.lifetime).toBeCloseTo(m.lifetime * m.trailLength * m.droopy, 5);
    expect(tail.size).toBeCloseTo(m.size * m.trailThickness, 5);
  });

  it('tip part boosts only tipBrightness', () => {
    const m = from(['bright tip']);
    const tip = resolvePartAdjustment(m, 'tip');
    const base = resolvePartAdjustment(m, 'base');
    expect(tip.brightness).toBeGreaterThan(base.brightness);
    expect(tip.size).toBe(base.size);
    expect(tip.spread).toBe(base.spread);
  });

  it('mine part folds height into size and uniformity into spread', () => {
    const m = from(['high', 'ragged']);
    const mine = resolvePartAdjustment(m, 'mine');
    expect(mine.size).toBeCloseTo(m.size * m.height, 5);
    expect(mine.spread).toBeCloseTo(m.spread * m.uniformity, 5);
  });

  it('petal part folds uniformity into spread and exposes star count', () => {
    const m = from(['dense', 'uniform']);
    const petal = resolvePartAdjustment(m, 'petal');
    expect(petal.spread).toBeCloseTo(m.spread * m.uniformity, 5);
    expect(petal.count).toBe(m.stars);
    expect(petal.count).toBeGreaterThan(1);
  });

  it('base part is a pure passthrough of aggregate axes', () => {
    const m = from(['big', 'bright', 'fast']);
    const base = resolvePartAdjustment(m, 'base');
    expect(base.spread).toBe(m.spread);
    expect(base.brightness).toBe(m.brightness);
    expect(base.speed).toBe(m.speed);
    expect(base.count).toBe(m.stars);
  });
});
