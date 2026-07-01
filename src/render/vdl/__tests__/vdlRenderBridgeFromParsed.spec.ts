/**
 * VDL Render Bridge — Parser Adapter (Wiring Pass 1)
 *
 * Validates that `buildVdlRenderPlanFromParsed` accepts raw parser output
 * (singular `firingPattern`, raw `adjustments[]`) and normalizes it into
 * the render plan consumers expect.
 */
import { describe, it, expect } from 'vitest';
import {
  buildVdlRenderPlan,
  buildVdlRenderPlanFromParsed,
} from '../vdlRenderBridge';

describe('buildVdlRenderPlanFromParsed', () => {
  it('normalizes parser-native singular firingPattern into tubes[]', () => {
    const plan = buildVdlRenderPlanFromParsed({
      firingPattern: 'FNR',
      fanAngleDeg: 60,
      shotCount: 5,
    });
    expect(plan.active).toBe(true);
    expect(plan.tubes).toHaveLength(5);
    // FN* pattern → symmetric fan around 0
    expect(plan.tubes[0].angleRad).toBeLessThan(0);
    expect(plan.tubes[4].angleRad).toBeGreaterThan(0);
  });

  it('auto-types raw `adjustments[]` via toTypedAdjustments()', () => {
    const plan = buildVdlRenderPlanFromParsed({
      adjustments: ['very big', 'fast'],
    });
    // "very big" → spread↑; "fast" → speed↑ (per ADJ_MAP)
    expect(plan.adjustments.spread).toBeGreaterThan(1);
    expect(plan.adjustments.speed).toBeGreaterThan(1);
  });

  it('infers tubeCount from shotCount / cakeSegments / exactTubes', () => {
    expect(buildVdlRenderPlanFromParsed({ shotCount: 7, firingPattern: 'STR' }).tubes).toHaveLength(7);
    expect(
      buildVdlRenderPlanFromParsed({
        cakeSegments: [{ body: 'a' }, { body: 'b' }, { body: 'c' }],
        firingPattern: 'STR',
      }).tubes,
    ).toHaveLength(3);
    expect(
      buildVdlRenderPlanFromParsed({
        exactTubes: [
          { angleDeg: 0, delayMs: 0 },
          { angleDeg: 45, delayMs: 100 },
        ],
        firingPattern: 'STR',
      }).tubes,
    ).toHaveLength(2);
  });

  it('back-compat: typedAdjustments still wins if provided', () => {
    const plan = buildVdlRenderPlan({
      typedAdjustments: [{ kind: 'size', intensity: 3 }],
      adjustments: ['Slow'], // should be ignored when typedAdjustments provided
    });
    expect(plan.adjustments.size).toBeGreaterThan(1);
    // speed neutral since raw adjustments were skipped
    expect(plan.adjustments.speed).toBeCloseTo(1, 5);
  });

  it('withModifiers pass through untouched', () => {
    const plan = buildVdlRenderPlanFromParsed({
      withModifiers: [{ kind: 'mine', color: 'red' }],
    });
    expect(plan.withModifiers).toHaveLength(1);
    expect(plan.withModifiers[0].kind).toBe('mine');
  });
});
