import { describe, it, expect } from 'vitest';
import { resolveAdjustments } from '@/render/vdl/vdlRenderBridge';
import type { TypedAdjustment } from '@/lib/vdlAdjustments';

// New AdjustmentKind → multiplier axis mapping (Gap Sweep Rodada 3).
// Ensures the bridge doesn't silently fall-through kinds emitted by
// vdlAdjustments.ts that weren't previously wired.

function make(kind: TypedAdjustment['kind'], intensity: number): TypedAdjustment {
  return { term: `synthetic ${kind}`, kind, intensity: intensity as any, value: 1 };
}

describe('resolveAdjustments — extended kind coverage', () => {
  it('stars/trailThickness/trailLength → size axis', () => {
    for (const k of ['stars', 'trailThickness', 'trailLength'] as const) {
      const r = resolveAdjustments({ typedAdjustments: [make(k, 2)] } as any);
      expect(r.size, `${k} should nudge size`).toBeGreaterThan(1);
      expect(r.spread, `${k} must not spill into spread`).toBe(1);
    }
  });

  it('trailBrightness/tipBrightness → brightness axis', () => {
    for (const k of ['trailBrightness', 'tipBrightness'] as const) {
      const r = resolveAdjustments({ typedAdjustments: [make(k, 3)] } as any);
      expect(r.brightness).toBeGreaterThan(1);
      expect(r.size).toBe(1);
    }
  });

  it('droopy → lifetime axis', () => {
    const r = resolveAdjustments({ typedAdjustments: [make('droopy', 2)] } as any);
    expect(r.lifetime).toBeGreaterThan(1);
  });

  it('uniform is inverse-spread (tightens the break)', () => {
    const r = resolveAdjustments({ typedAdjustments: [make('uniform', 2)] } as any);
    expect(r.spread).toBeLessThan(1);
  });

  it('ragged spreads the break', () => {
    const r = resolveAdjustments({ typedAdjustments: [make('ragged', 2)] } as any);
    expect(r.spread).toBeGreaterThan(1);
  });

  it('all multipliers stay clamped', () => {
    const runaway: TypedAdjustment[] = Array.from({ length: 20 }, () => make('stars', 3));
    const r = resolveAdjustments({ typedAdjustments: runaway } as any);
    expect(r.size).toBeLessThanOrEqual(2.5);
  });
});
