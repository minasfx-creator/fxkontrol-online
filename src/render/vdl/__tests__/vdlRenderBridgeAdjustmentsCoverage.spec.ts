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
  it('stars → dedicated stars axis (+ gentle size hint)', () => {
    const r = resolveAdjustments({ typedAdjustments: [make('stars', 2)] } as any);
    expect(r.stars).toBeGreaterThan(1);
    expect(r.size).toBeGreaterThan(1);
    expect(r.spread).toBe(1);
  });

  it('trailThickness → dedicated field (+ size hint)', () => {
    const r = resolveAdjustments({ typedAdjustments: [make('trailThickness', 2)] } as any);
    expect(r.trailThickness).toBeGreaterThan(1);
    expect(r.size).toBeGreaterThan(1);
    expect(r.spread).toBe(1);
  });

  it('trailLength → dedicated field (+ lifetime hint, not size)', () => {
    const r = resolveAdjustments({ typedAdjustments: [make('trailLength', 2)] } as any);
    expect(r.trailLength).toBeGreaterThan(1);
    expect(r.lifetime).toBeGreaterThan(1);
    expect(r.spread).toBe(1);
  });

  it('trailBrightness/tipBrightness → typed fields (+ brightness hint)', () => {
    for (const k of ['trailBrightness', 'tipBrightness'] as const) {
      const r = resolveAdjustments({ typedAdjustments: [make(k, 3)] } as any);
      expect(r[k]).toBeGreaterThan(1);
      expect(r.brightness).toBeGreaterThan(1);
      expect(r.size).toBe(1);
    }
  });

  it('droopy → droopy axis (+ lifetime hint)', () => {
    const r = resolveAdjustments({ typedAdjustments: [make('droopy', 2)] } as any);
    expect(r.droopy).toBeGreaterThan(1);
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
