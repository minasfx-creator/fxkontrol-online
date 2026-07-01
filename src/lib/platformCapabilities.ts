/**
 * platformCapabilities — single source of truth for transport availability.
 *
 * Pure detection, cached per session, zero side-effects. Consumers should
 * use this to render honest UI (never simulate a transport that is unavailable).
 */

export type PlatformKind = 'ios' | 'android' | 'web';

export interface PlatformCapabilities {
  isNative: boolean;
  platform: PlatformKind;
  hasWebSerial: boolean;
  hasWebUsb: boolean;
  /** True if a Capacitor USB-serial plugin is present at runtime. */
  hasCapacitorSerial: boolean;
}

let _cache: PlatformCapabilities | null = null;

function detectPlatform(): PlatformKind {
  if (typeof navigator === 'undefined') return 'web';
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  // Some iPadOS reports as Mac — check touch points
  if (/Macintosh/.test(ua) && (navigator as any).maxTouchPoints > 1) return 'ios';
  return 'web';
}

function detectCapacitorNative(): boolean {
  const g = globalThis as any;
  try {
    if (g.Capacitor?.isNativePlatform) return !!g.Capacitor.isNativePlatform();
    if (typeof g.Capacitor?.isNative === 'boolean') return g.Capacitor.isNative;
  } catch { /* ignore */ }
  return false;
}

function detectCapacitorSerial(): boolean {
  const g = globalThis as any;
  // Any of the known plugin shapes we support.
  if (g.CapacitorUsbSerial) return true;
  if (g.Capacitor?.Plugins?.UsbSerial) return true;
  if (g.Capacitor?.Plugins?.CapacitorUsbSerial) return true;
  return false;
}

export function getPlatformCapabilities(): PlatformCapabilities {
  if (_cache) return _cache;
  const nav: any = typeof navigator !== 'undefined' ? navigator : {};
  _cache = {
    isNative: detectCapacitorNative(),
    platform: detectPlatform(),
    hasWebSerial: !!nav.serial,
    hasWebUsb: !!nav.usb,
    hasCapacitorSerial: detectCapacitorSerial(),
  };
  return _cache;
}

/** Test-only: clear the memoized detection. */
export function __resetPlatformCapabilitiesCache(): void {
  _cache = null;
}
