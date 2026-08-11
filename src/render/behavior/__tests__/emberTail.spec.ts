import { describe, it, expect } from 'vitest';
import { hdrEmberTail, linearEmberTail, emberTail } from '../emberTail';

describe('emberTail', () => {
  it('nasce com headroom HDR (>1) e apaga em 1.0', () => {
    expect(hdrEmberTail(0)).toBeGreaterThan(2);
    expect(hdrEmberTail(1)).toBe(0);
    expect(hdrEmberTail(1.5)).toBe(0);
  });

  it('é monotonicamente decrescente', () => {
    let prev = Infinity;
    for (let i = 0; i <= 100; i++) {
      const v = hdrEmberTail(i / 100);
      expect(v).toBeLessThanOrEqual(prev + 1e-9);
      prev = v;
    }
  });

  it('cai mais rápido que a rampa linear na metade da vida', () => {
    expect(hdrEmberTail(0.5)).toBeLessThan(linearEmberTail(0.5));
  });

  it('preserva cauda longa não-nula perto do fim', () => {
    expect(hdrEmberTail(0.9)).toBeGreaterThan(0);
  });

  it('emberTail respeita o fallback legado', () => {
    expect(emberTail(0.4, false)).toBeCloseTo(0.6, 6);
    expect(emberTail(0.4, true)).toBeCloseTo(hdrEmberTail(0.4), 6);
  });
});
