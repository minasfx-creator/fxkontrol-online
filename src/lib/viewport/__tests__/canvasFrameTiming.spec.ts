import { describe, expect, it } from 'vitest';
import { CanvasFrameSampler, isFreshCanvasTiming } from '../canvasFrameTiming';

describe('canvas frame timing', () => {
  it('does not invent readings before two frames', () => {
    const sampler = new CanvasFrameSampler();
    expect(sampler.summarize()).toBeUndefined();
    sampler.record(100);
    expect(sampler.summarize()).toBeUndefined();
  });
  it('measures rendered frame intervals and nearest-rank p95', () => {
    const sampler = new CanvasFrameSampler();
    let now = 0;
    sampler.record(now);
    for (let i = 0; i < 20; i++) {
      now += i >= 18 ? 80 : 16;
      sampler.record(now);
    }
    const result = sampler.summarize()!;
    expect(result.samples).toBe(20);
    expect(result.meanMs).toBeCloseTo(22.4);
    expect(result.p95Ms).toBe(80);
    expect(result.fps).toBeCloseTo(1000 / 22.4);
  });
  it('retains long visible stalls and bounds sample memory', () => {
    const sampler = new CanvasFrameSampler();
    for (let i = 0; i <= 130; i++) sampler.record(i * 10);
    sampler.record(4300);
    const result = sampler.summarize()!;
    expect(result.samples).toBe(120);
    expect(result.meanMs).toBeCloseTo((119 * 10 + 3000) / 120);
  });
  it('ignores non-finite and non-monotonic samples', () => {
    const sampler = new CanvasFrameSampler();
    for (const t of [100, NaN, 50, 100, Infinity, 120]) sampler.record(t);
    expect(sampler.summarize()?.meanMs).toBe(20);
  });
  it('resets across hidden-tab gaps and rejects stale readings', () => {
    const sampler = new CanvasFrameSampler();
    sampler.record(100);
    sampler.record(120);
    const result = sampler.summarize();
    expect(isFreshCanvasTiming(result, 2120)).toBe(true);
    expect(isFreshCanvasTiming(result, 2121)).toBe(false);
    expect(isFreshCanvasTiming(result, 110)).toBe(false);
    sampler.reset();
    sampler.record(100000);
    expect(sampler.summarize()).toBeUndefined();
    sampler.record(100020);
    expect(sampler.summarize()?.meanMs).toBe(20);
  });
});
