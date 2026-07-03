/**
 * Tests for fxkDmxHardwareScanner — honest multi-transport aggregation.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { scanFxkDmxHardware, pickBestScan } from '@/lib/fxkDmxHardwareScanner';
import { __resetPlatformCapabilitiesCache } from '@/lib/platformCapabilities';

describe('fxkDmxHardwareScanner', () => {
  beforeEach(() => {
    __resetPlatformCapabilitiesCache();
    // Wipe any browser API mocks
    delete (globalThis as any).navigator;
    delete (globalThis as any).CapacitorUsbSerial;
    delete (globalThis as any).Capacitor;
    delete (globalThis as any).fxkArtNetBridge;
    (globalThis as any).navigator = { userAgent: 'node-test' };
  });

  afterEach(() => {
    __resetPlatformCapabilitiesCache();
    vi.restoreAllMocks();
  });

  it('returns all-unavailable when no hardware APIs exist', async () => {
    const res = await scanFxkDmxHardware({ usbTimeoutMs: 200, artnetTimeoutMs: 200 });
    expect(res).toHaveLength(4);
    for (const r of res) {
      expect(r.status).toBe('unavailable');
    }
    expect(pickBestScan(res)).toBeNull();
  });

  it('reports web-serial found when a known FTDI port is granted', async () => {
    (globalThis as any).navigator = {
      userAgent: 'chrome-test',
      serial: {
        getPorts: async () => [{
          getInfo: () => ({ usbVendorId: 0x0403, usbProductId: 0x6001 }),
        }],
      },
    };
    const res = await scanFxkDmxHardware({ usbTimeoutMs: 500, skip: { artnet: true } });
    const ws = res.find(r => r.transport === 'web-serial');
    expect(ws?.status).toBe('found');
    expect(ws?.device?.adapterId).toBe('enttec-open');
    expect(pickBestScan(res)?.transport).toBe('web-serial');
  });

  it('dedupes WebUSB when Web Serial already claims same FTDI', async () => {
    (globalThis as any).navigator = {
      userAgent: 'chrome-test',
      serial: {
        getPorts: async () => [{
          getInfo: () => ({ usbVendorId: 0x0403, usbProductId: 0x6001 }),
        }],
      },
      usb: {
        getDevices: async () => [{
          vendorId: 0x0403, productId: 0x6001, productName: 'FTDI Dup',
        }],
      },
    };
    const res = await scanFxkDmxHardware({ usbTimeoutMs: 500, skip: { artnet: true } });
    const usb = res.find(r => r.transport === 'webusb-ftdi');
    expect(usb?.status).toBe('none');
    expect(usb?.device).toBeUndefined();
  });

  it('reports artnet unavailable when no bridge is injected', async () => {
    const res = await scanFxkDmxHardware({ usbTimeoutMs: 200, artnetTimeoutMs: 300 });
    const an = res.find(r => r.transport === 'artnet');
    expect(an?.status).toBe('unavailable');
  });

  it('reports capacitor-usb unavailable when plugin is missing', async () => {
    const res = await scanFxkDmxHardware({ usbTimeoutMs: 200 });
    const cap = res.find(r => r.transport === 'capacitor-usb');
    expect(cap?.status).toBe('unavailable');
  });

  it('respects hard timeout on stuck web-serial probe', async () => {
    (globalThis as any).navigator = {
      userAgent: 'chrome-test',
      serial: {
        getPorts: () => new Promise(() => {}), // never resolves
      },
    };
    const res = await scanFxkDmxHardware({ usbTimeoutMs: 120, skip: { artnet: true } });
    const ws = res.find(r => r.transport === 'web-serial');
    expect(['timeout', 'error']).toContain(ws?.status);
  });
});
