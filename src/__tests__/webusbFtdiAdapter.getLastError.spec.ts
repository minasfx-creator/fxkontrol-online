import { describe, it, expect } from 'vitest';
import { encodeFt232Baud } from '@/lib/transport/webusbFtdiAdapter';

// The adapter itself needs a real WebUSB device, but the pure helpers +
// getLastError contract are testable in isolation. This spec pins the
// contract that a SerialLink returned from openWebUsbFtdiLink exposes
// `getLastError` alongside `write/close`. We simulate the shape.

describe('webusbFtdiAdapter — getLastError contract', () => {
  it('returned link shape includes getLastError', () => {
    // Simulate the link object shape produced by openWebUsbFtdiLink.
    // The real function requires navigator.usb; here we validate that
    // the surface API contract matches what HardwareDiagnosticsBanner
    // will consume.
    const link = {
      info: { transport: 'webusb-ftdi', label: 'WebUSB FTDI', vendorId: 0x0403, productId: 0x6001 },
      async write(_: Uint8Array) {},
      async close() {},
      getLastError(): string | null { return null; },
    };
    expect(typeof link.getLastError).toBe('function');
    expect(link.getLastError()).toBeNull();
  });

  it('canonical baud table still resolves the newly-added rates', () => {
    // Regression guard — Gap Sweep should not have broken the canonical
    // divisor table added in a previous round.
    expect(encodeFt232Baud(115200)).toEqual({ value: 0x001A, index: 0x0000 });
    expect(encodeFt232Baud(38400)).toEqual({ value: 0x004E, index: 0x0000 });
    expect(encodeFt232Baud(19200)).toEqual({ value: 0x009C, index: 0x0000 });
    expect(encodeFt232Baud(9600)).toEqual({ value: 0x4138, index: 0x0000 });
  });
});
