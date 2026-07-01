import { describe, it, expect } from 'vitest';
import { encodeFt232Baud } from '@/lib/transport/webusbFtdiAdapter';

describe('encodeFt232Baud (canonical)', () => {
  it('encodes 250000 baud (DMX) as divisor 0x000C', () => {
    expect(encodeFt232Baud(250000)).toEqual({ value: 0x000C, index: 0x0000 });
  });
  it('encodes 57600 baud (ENTTEC Pro widget) as divisor 0x0034', () => {
    expect(encodeFt232Baud(57600)).toEqual({ value: 0x0034, index: 0x0000 });
  });
  it('produces a plausible value for 115200 baud', () => {
    const { value, index } = encodeFt232Baud(115200);
    // Integer divisor 26 (0x1A) + fractional; sanity bounds only.
    expect(value & 0x3FFF).toBeGreaterThanOrEqual(0x001A);
    expect(value & 0x3FFF).toBeLessThanOrEqual(0x001B);
    expect(index === 0 || index === 1).toBe(true);
  });
  it('throws on invalid baud', () => {
    expect(() => encodeFt232Baud(0)).toThrow();
  });
});
