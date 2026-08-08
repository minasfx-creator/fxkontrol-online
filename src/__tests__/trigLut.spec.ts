import { describe, it, expect } from 'vitest';
import { fastSin, fastCos } from '@/lib/trigLut';

describe('trigLut', () => {
  it('aproxima Math.sin/Math.cos dentro de 1e-5', () => {
    for (let i = -720; i <= 720; i += 3) {
      const x = (i * Math.PI) / 180;
      expect(Math.abs(fastSin(x) - Math.sin(x))).toBeLessThan(1e-5);
      expect(Math.abs(fastCos(x) - Math.cos(x))).toBeLessThan(1e-5);
    }
  });

  it('trata valores não finitos sem NaN', () => {
    expect(fastSin(NaN)).toBe(0);
    expect(fastSin(Infinity)).toBe(0);
  });

  it('é periódico em 2π', () => {
    const x = 1.234;
    expect(Math.abs(fastSin(x) - fastSin(x + Math.PI * 2 * 5))).toBeLessThan(1e-5);
  });
});
