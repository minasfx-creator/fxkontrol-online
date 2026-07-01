import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { __resetPlatformCapabilitiesCache } from '@/lib/platformCapabilities';

const originalNav = (globalThis as any).navigator;
const originalCap = (globalThis as any).Capacitor;
const originalCapPlugin = (globalThis as any).CapacitorUsbSerial;

async function importFresh() {
  vi.resetModules();
  return await import('@/lib/transport/serialBridge');
}

describe('serialBridge', () => {
  beforeEach(() => __resetPlatformCapabilitiesCache());
  afterEach(() => {
    (globalThis as any).navigator = originalNav;
    (globalThis as any).Capacitor = originalCap;
    (globalThis as any).CapacitorUsbSerial = originalCapPlugin;
    __resetPlatformCapabilitiesCache();
  });

  it('lista transportes disponíveis honestamente', async () => {
    (globalThis as any).navigator = {
      userAgent: 'chrome desktop',
      serial: {},
      usb: {},
    };
    delete (globalThis as any).Capacitor;
    delete (globalThis as any).CapacitorUsbSerial;
    const { listAvailableTransports } = await importFresh();
    expect(listAvailableTransports()).toEqual(['web-serial', 'webusb-ftdi']);
  });

  it('lança unavailable quando nada está disponível (iOS PWA)', async () => {
    (globalThis as any).navigator = { userAgent: 'iPhone' };
    delete (globalThis as any).Capacitor;
    delete (globalThis as any).CapacitorUsbSerial;
    const { openSerialLink, SerialBridgeError } = await importFresh();
    await expect(openSerialLink({ baudRate: 250000 })).rejects.toBeInstanceOf(SerialBridgeError);
    try {
      await openSerialLink({ baudRate: 250000 });
    } catch (e: any) {
      expect(e.reason).toBe('unavailable');
    }
  });

  it('propaga reason=no-device sem tentar transporte seguinte', async () => {
    const requestPort = vi.fn().mockRejectedValue(Object.assign(new Error('canceled'), { name: 'NotFoundError' }));
    (globalThis as any).navigator = {
      userAgent: 'chrome',
      serial: { requestPort },
      usb: { requestDevice: vi.fn() },
    };
    delete (globalThis as any).Capacitor;
    delete (globalThis as any).CapacitorUsbSerial;
    const { openSerialLink, SerialBridgeError } = await importFresh();
    let caught: any;
    try { await openSerialLink({ baudRate: 250000 }); } catch (e) { caught = e; }
    expect(caught).toBeInstanceOf(SerialBridgeError);
    expect(caught.reason).toBe('no-device');
    // WebUSB path never tried (short-circuit on user cancel)
    expect(((globalThis as any).navigator.usb.requestDevice as any).mock.calls.length).toBe(0);
  });

  it('respeita preferred quando disponível', async () => {
    const webusbRequest = vi.fn().mockRejectedValue(Object.assign(new Error('cancel'), { name: 'NotFoundError' }));
    const serialRequest = vi.fn();
    (globalThis as any).navigator = {
      userAgent: 'chrome',
      serial: { requestPort: serialRequest },
      usb: { requestDevice: webusbRequest },
    };
    const { openSerialLink } = await importFresh();
    await openSerialLink({ baudRate: 250000, preferred: 'webusb-ftdi' }).catch(() => {});
    expect(webusbRequest).toHaveBeenCalled();
    expect(serialRequest).not.toHaveBeenCalled();
  });
});
