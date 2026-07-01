import { describe, it, expect } from 'vitest';
import {
  resolveFiringOffsets,
  resolveCakeTimeline,
  resolveChainSchedule,
  resolveAdjustments,
  buildVdlRenderPlan,
} from '@/render/vdl/vdlRenderBridge';

describe('vdlRenderBridge', () => {
  it('STR pattern: all tubes vertical with sequential spacing', () => {
    const r = resolveFiringOffsets('STR', 5, 45, 100);
    expect(r).toHaveLength(5);
    expect(r.every((t) => t.angleRad === 0)).toBe(true);
    expect(r.map((t) => t.delayMs)).toEqual([0, 100, 200, 300, 400]);
  });

  it('FN pattern: symmetric fan from -22.5° to +22.5°', () => {
    const r = resolveFiringOffsets('FN', 3, 45);
    expect(r[0].angleRad).toBeCloseTo(-Math.PI / 8, 3);
    expect(r[1].angleRad).toBeCloseTo(0, 3);
    expect(r[2].angleRad).toBeCloseTo(Math.PI / 8, 3);
    expect(r.every((t) => t.delayMs === 0)).toBe(true);
  });

  it('cake timeline: accumulates duration + delay', () => {
    const plan = resolveCakeTimeline({
      cakeSegments: [
        { body: 'a', dur: 1, htm: 30 },
        { body: 'b', dur: 0.5, dlyOverride: 0.2 },
      ],
    });
    expect(plan).toHaveLength(2);
    expect(plan[0].startMs).toBe(0);
    expect(plan[0].durationMs).toBe(1000);
    expect(plan[1].startMs).toBe(1200);
    expect(plan[1].durationMs).toBe(500);
  });

  it('chain schedule: N steps with cumulative delay', () => {
    const s = resolveChainSchedule({
      isChain: true,
      chainCount: 4,
      chainEffects: ['peony', 'peony', 'peony', 'peony'],
      chainDelays: [0.2, 0.2, 0.2, 0.2],
    });
    expect(s).toHaveLength(4);
    expect(s[3].delayMs).toBe(800);
  });

  it('adjustments: intensity +2 on spread → ~1.24x', () => {
    const m = resolveAdjustments({
      typedAdjustments: [{ kind: 'spread', intensity: 2 }],
    });
    expect(m.spread).toBeCloseTo(1.24, 2);
    expect(m.speed).toBe(1);
  });

  it('buildVdlRenderPlan wires all subsystems', () => {
    const plan = buildVdlRenderPlan(
      {
        firingPatterns: ['FN'],
        fanAngleDeg: 60,
        isChain: true,
        chainCount: 3,
        chainDelays: [0.15, 0.15, 0.15],
        typedAdjustments: [{ kind: 'brightness', intensity: 1 }],
      },
      3,
    );
    expect(plan.active).toBe(true);
    expect(plan.tubes).toHaveLength(3);
    expect(plan.chain).toHaveLength(3);
    expect(plan.adjustments.brightness).toBeCloseTo(1.12, 2);
  });

  it('empty input returns neutral plan', () => {
    const plan = buildVdlRenderPlan({}, 1);
    expect(plan.tubes).toHaveLength(1);
    expect(plan.tubes[0].angleRad).toBe(0);
    expect(plan.adjustments.spread).toBe(1);
  });
});
