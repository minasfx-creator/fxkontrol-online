/**
 * VDL Render Bridge — rowPlans (cakeDescription passthrough).
 */
import { describe, it, expect } from 'vitest';
import { buildVdlRenderPlan } from '../vdlRenderBridge';

describe('VdlRenderPlan — cakeDescription rowPlans', () => {
  it('flattens rowSpecs into per-row plans (1-based → 0-based)', () => {
    const plan = buildVdlRenderPlan({
      cakeDescription: {
        declaredRowCount: 4,
        bodyFiringPattern: 'FNT',
        rowSpecs: [
          { rows: [1, 2, 3], firing: { pattern: 'STR', delayMs: 0, durationMs: 500, parallel: false, tubeLabels: ['a'] } },
          { rows: [4], firing: { pattern: 'FNR', delayMs: 200, durationMs: 800, parallel: false, tubeLabels: ['b'] } },
        ],
      },
    });
    expect(plan.rowPlans).toHaveLength(4);
    expect(plan.rowPlans[0]).toMatchObject({ rowIndex: 0, pattern: 'STR', delayMs: 0, durationMs: 500 });
    expect(plan.rowPlans[3]).toMatchObject({ rowIndex: 3, pattern: 'FNR', delayMs: 200, durationMs: 800 });
  });

  it('falls back to bodyFiringPattern when row firing is null', () => {
    const plan = buildVdlRenderPlan({
      cakeDescription: {
        declaredRowCount: 2,
        bodyFiringPattern: 'Z-Shape',
        rowSpecs: [
          { rows: [1, 2], firing: null },
        ],
      },
    });
    expect(plan.rowPlans).toHaveLength(2);
    expect(plan.rowPlans[0].pattern).toBe('Z-Shape');
    expect(plan.rowPlans[0].delayMs).toBe(-1);
    expect(plan.rowPlans[1].parallel).toBe(false);
  });

  it('empty rowPlans by default', () => {
    expect(buildVdlRenderPlan({}).rowPlans).toEqual([]);
  });

  it('sorts by rowIndex', () => {
    const plan = buildVdlRenderPlan({
      cakeDescription: {
        rowSpecs: [
          { rows: [3], firing: { pattern: 'STR' } },
          { rows: [1, 2], firing: { pattern: 'FNT' } },
        ],
      },
    });
    expect(plan.rowPlans.map((p) => p.rowIndex)).toEqual([0, 1, 2]);
  });
});
