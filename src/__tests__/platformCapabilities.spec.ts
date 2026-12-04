import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  getPlatformCapabilities,
  __resetPlatformCapabilitiesCache,
} from '@/lib/platformCapabilities';

const originalNav = (globalThis as any).navigator;
const originalCap = (globalThis as any).Capacitor;
const originalCapPlugin = (globalThis as any).CapacitorUsbSerial;

function setNav(ua: string, extras: Record<string, any> = {}) {
  (globalThis as any).navigator = { userAgent: ua, ...extras };
}

describe('platformCapabilities', () => {
  beforeEach(() => __resetPlatformCapabilitiesCache());
  afterEach(() => {
    (globalThis as any).navigator = originalNav;
    (globalThis as any).Capacitor = originalCap;
    (globalThis as any).CapacitorUsbSerial = originalCapPlugin;
    __resetPlatformCapabilitiesCache();
  });

  it('detects desktop Chrome with Web Serial', () => {
    setNav('Mozilla/5.0 (Windows NT 10.0) Chrome/120', { serial: {}, usb: {} });
    delete (globalThis as any).Capacitor;
    delete (globalThis as any).CapacitorUsbSerial;
    const caps = getPlatformCapabilities();
    expect(caps.platform).toBe('web');
    expect(caps.isNative).toBe(false);
    expect(caps.hasWebSerial).toBe(true);
    expect(caps.hasWebUsb).toBe(true);
    expect(caps.hasCapacitorSerial).toBe(false);
  });

  it('detects iOS PWA without any USB serial', () => {
    setNav('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)');
    delete (globalThis as any).Capacitor;
    delete (globalThis as any).CapacitorUsbSerial;
    const caps = getPlatformCapabilities();
    expect(caps.platform).toBe('ios');
    expect(caps.hasWebSerial).toBe(false);
    expect(caps.hasWebUsb).toBe(false);
    expect(caps.hasCapacitorSerial).toBe(false);
  });

  it('detects Android nativo com plugin Capacitor USB serial', () => {
    setNav('Mozilla/5.0 (Linux; Android 14)');
    (globalThis as any).Capacitor = { isNativePlatform: () => true };
    (globalThis as any).CapacitorUsbSerial = {};
    const caps = getPlatformCapabilities();
    expect(caps.platform).toBe('android');
    expect(caps.isNative).toBe(true);
    expect(caps.hasCapacitorSerial).toBe(true);
  });

  it('memoiza resultados até reset explícito', () => {
    setNav('Mozilla/5.0 (iPhone)');
    const a = getPlatformCapabilities();
    setNav('Mozilla/5.0 (Windows) Chrome', { serial: {} });
    const b = getPlatformCapabilities();
    expect(b).toBe(a); // cached
    __resetPlatformCapabilitiesCache();
    const c = getPlatformCapabilities();
    expect(c).not.toBe(a);
    expect(c.hasWebSerial).toBe(true);
  });
});
