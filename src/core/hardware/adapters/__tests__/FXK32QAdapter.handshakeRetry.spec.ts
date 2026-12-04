import { describe, it, expect } from 'vitest';
import { FXK32QAdapter } from '../FXK32QAdapter';

describe('FXK32QAdapter.markHandshakeTimeout — retry budget before drop', () => {
  it('first timeout: keeps connection, sets lastError (degraded)', () => {
    const a = new FXK32QAdapter();
    a.markConnected({ transport: 'serial_usb', serialNumber: 'FXK32Q-01' });

    const count = a.markHandshakeTimeout();
    expect(count).toBe(1);

    const s = a.getState();
    expect(s.connected).toBe(true);
    expect(s.lastError).toMatch(/Handshake timeout \(1\/2\)/);
    expect(a.getConnectionState()).toBe('degraded');
  });

  it('second timeout: exceeds budget → disconnects and records exhausted', () => {
    const a = new FXK32QAdapter();
    a.markConnected({ transport: 'serial_usb', serialNumber: 'FXK32Q-01' });
    a.markHandshakeOk({ firmware: '1.0.0' });

    a.markHandshakeTimeout(); // 1/2 — degraded
    const finalCount = a.markHandshakeTimeout(); // 2/2 — drop

    expect(finalCount).toBe(2);
    const s = a.getState();
    expect(s.connected).toBe(false);
    expect(s.firmware).toBeNull();
    expect(s.lastError).toBe('Handshake retries exhausted');
    expect(a.getConnectionState()).toBe('disconnected');
  });

  it('markHandshakeOk resets the timeout counter', () => {
    const a = new FXK32QAdapter();
    a.markConnected({ transport: 'serial_usb' });
    a.markHandshakeTimeout(); // 1/2
    a.markHandshakeOk({ firmware: '1.0.0' });
    // Next timeout should count from zero again
    expect(a.markHandshakeTimeout()).toBe(1);
    expect(a.getState().connected).toBe(true);
  });
});
