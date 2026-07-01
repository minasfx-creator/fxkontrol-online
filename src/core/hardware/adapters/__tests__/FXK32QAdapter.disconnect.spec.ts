import { describe, it, expect } from 'vitest';
import { FXK32QAdapter } from '../FXK32QAdapter';

describe('FXK32QAdapter.markDisconnected — clears volatile session state', () => {
  it('drops firmware/serial/handshake so a stale plug does not leak across replug', () => {
    const a = new FXK32QAdapter();
    a.markConnected({ transport: 'serial_usb', serialNumber: 'FXK32Q-0001' });
    a.markHandshakeOk({ firmware: '1.2.3', latencyMs: 42, rssi: -60 });

    const before = a.getState();
    expect(before.connected).toBe(true);
    expect(before.firmware).toBe('1.2.3');
    expect(before.serialNumber).toBe('FXK32Q-0001');

    a.markDisconnected();

    const after = a.getState();
    expect(after.connected).toBe(false);
    expect(after.firmware).toBeNull();
    expect(after.serialNumber).toBeNull();
    expect(after.linkLatencyMs).toBeNull();
    expect(after.rssi).toBeNull();
    expect(after.lastHandshakeAt).toBeNull();
    expect(after.transport).toBe('none');
  });
});
