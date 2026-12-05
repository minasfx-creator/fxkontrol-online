import { describe, it, expect, vi } from 'vitest';
import { inspectBluetoothCapability } from '../browserBluetooth';

describe('local Bluetooth capability diagnostic', () => {
  it('does not call the API in insecure contexts', async () => {
    const getAvailability = vi.fn(async () => true);
    expect(await inspectBluetoothCapability(false, { getAvailability })).toBe('insecure');
    expect(getAvailability).not.toHaveBeenCalled();
  });
  it('distinguishes unsupported from unknown', async () => {
    expect(await inspectBluetoothCapability(true)).toBe('unsupported');
    expect(await inspectBluetoothCapability(true, {})).toBe('unknown');
  });
  it('reports nominal availability only', async () => {
    expect(await inspectBluetoothCapability(true, { getAvailability: async () => true })).toBe('available');
    expect(await inspectBluetoothCapability(true, { getAvailability: async () => false })).toBe('unavailable');
  });
  it('handles rejected availability queries', async () => {
    expect(await inspectBluetoothCapability(true, { getAvailability: async () => { throw new Error('denied'); } })).toBe('error');
  });
});
