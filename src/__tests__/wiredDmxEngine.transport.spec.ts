import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@/lib/transport/serialBridge', () => {
  const write = vi.fn().mockResolvedValue(undefined);
  const close = vi.fn().mockResolvedValue(undefined);
  const link = {
    write, close,
    info: { transport: 'web-serial' as const, label: 'mock', vendorId: 0x0403, productId: 0x6001 },
  };
  return {
    openSerialLink: vi.fn().mockResolvedValue(link),
    listAvailableTransports: vi.fn().mockReturnValue(['web-serial']),
    SerialBridgeError: class extends Error { reason = 'io'; },
    __mockLink: link,
  };
});

import * as bridge from '@/lib/transport/serialBridge';
import {
  DMX_ADAPTERS,
  openDMXOutput,
  closeDMXOutput,
  sendDMXFrame,
  getActiveStream,
  getPreferredDmxTransport,
} from '@/lib/wiredDmxEngine';

const mockLink = (bridge as any).__mockLink;

describe('wiredDmxEngine · transport wiring', () => {
  beforeEach(() => {
    mockLink.write.mockClear();
    mockLink.close.mockClear();
    (bridge.openSerialLink as any).mockClear();
  });
  afterEach(async () => {
    const s = getActiveStream();
    if (s) await closeDMXOutput(s);
  });

  it('openDMXOutput calls openSerialLink with adapter params', async () => {
    const adapter = DMX_ADAPTERS[0]; // ENTTEC Open, 250000 8N2
    const stream = await openDMXOutput(adapter);
    expect(bridge.openSerialLink).toHaveBeenCalledWith(expect.objectContaining({
      baudRate: 250000, dataBits: 8, stopBits: 2, parity: 'none',
    }));
    expect(stream.link).toBe(mockLink);
    expect(getActiveStream()).toBe(stream);
  });

  it('sendDMXFrame routes bytes through link.write', async () => {
    const stream = await openDMXOutput(DMX_ADAPTERS[0]);
    await sendDMXFrame(stream, new Uint8Array(512));
    expect(mockLink.write).toHaveBeenCalledTimes(1);
    const frame = mockLink.write.mock.calls[0][0] as Uint8Array;
    expect(frame.length).toBe(513); // null start + 512 channels
    expect(frame[0]).toBe(0x00);
    expect(stream.framesSent).toBe(1);
  });

  it('closeDMXOutput closes the link and clears active stream', async () => {
    const stream = await openDMXOutput(DMX_ADAPTERS[0]);
    await closeDMXOutput(stream);
    expect(mockLink.close).toHaveBeenCalled();
    expect(getActiveStream()).toBeNull();
  });

  it('getPreferredDmxTransport reads from the bridge', () => {
    expect(getPreferredDmxTransport()).toBe('web-serial');
  });
});
