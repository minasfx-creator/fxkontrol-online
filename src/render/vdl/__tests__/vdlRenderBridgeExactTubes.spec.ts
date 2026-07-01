/**
 * VDL Render Bridge — exactTubes / withModifiers passthrough (wiring pass c+d).
 */
import { describe, it, expect } from 'vitest';
import { buildVdlRenderPlanFromParsed } from '../vdlRenderBridge';

describe('VdlRenderPlan — exactTubes + withModifiers passthrough', () => {
  it('exposes exactTubes[] verbatim on the plan', () => {
    const plan = buildVdlRenderPlanFromParsed({
      exactTubes: [
        { angleDeg: -30, delayMs: 0, label: 'a' },
        { angleDeg: 0, delayMs: 100, label: 'b' },
        { angleDeg: 30, delayMs: 100, label: 'c' },
      ],
    });
    expect(plan.exactTubes).toHaveLength(3);
    expect(plan.exactTubes[0].angleDeg).toBe(-30);
    expect(plan.exactTubes[2].delayMs).toBe(100);
    // Inferred tubeCount = 3 → tubes[] matches
    expect(plan.tubes).toHaveLength(3);
  });

  it('empty exactTubes by default', () => {
    const plan = buildVdlRenderPlanFromParsed({ shotCount: 4, firingPattern: 'STR' });
    expect(plan.exactTubes).toEqual([]);
  });

  it('withModifiers pass through for petal/tail shell overlays', () => {
    const plan = buildVdlRenderPlanFromParsed({
      withModifiers: [
        { kind: 'petal', color: '#ff0000', shape: 'ring' },
        { kind: 'tail', color: '#ffaa00' },
      ],
    });
    expect(plan.withModifiers).toHaveLength(2);
    expect(plan.withModifiers[0].kind).toBe('petal');
    expect(plan.withModifiers[1].kind).toBe('tail');
  });
});
