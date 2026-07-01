import { describe, it, expect } from 'vitest';
import { encodeFt232Baud } from '@/lib/transport/webusbFtdiAdapter';

describe('encodeFt232Baud — canonical divisors (FTDI AN232B-05)', () => {
  it.each([
    [250000, 0x000C, 0x0000],
    [115200, 0x001A, 0x0000],
    [57600,  0x0034, 0x0000],
    [38400,  0x004E, 0x0000],
    [19200,  0x009C, 0x0000],
    [9600,   0x4138, 0x0000],
  ])('baud=%i → value=0x%s index=0x%s', (baud, value, index) => {
    const enc = encodeFt232Baud(baud);
    expect(enc.value).toBe(value);
    expect(enc.index).toBe(index);
  });

  it('non-canonical baud still returns a finite divisor pair', () => {
    const enc = encodeFt232Baud(31250); // MIDI baud
    expect(Number.isFinite(enc.value)).toBe(true);
    expect(Number.isFinite(enc.index)).toBe(true);
    expect(enc.value).toBeGreaterThan(0);
  });

  it('invalid baud throws', () => {
    expect(() => encodeFt232Baud(0)).toThrow();
    expect(() => encodeFt232Baud(-1)).toThrow();
  });
});
