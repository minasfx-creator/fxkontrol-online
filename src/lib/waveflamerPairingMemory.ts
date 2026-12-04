/**
 * waveflamerPairingMemory — persists the last successful Waveflamer pairing
 * (adapter id + universe + count + startAddress) so the wizard can restore
 * it silently on next boot. Single-entry, versioned, quota-safe.
 */

const KEY = 'fxk.waveflamer.lastPairing.v1';

export interface WaveflamerPairingSnapshot {
  adapterId: string;
  transport: 'web-serial' | 'capacitor-usb' | 'webusb-ftdi' | 'artnet' | null;
  vendorId?: number;
  productId?: number;
  universe: number;
  profileId: string;
  count: number;
  startAddress: number;
  savedAt: number;
}

export function saveWaveflamerPairing(snap: Omit<WaveflamerPairingSnapshot, 'savedAt'>): void {
  try {
    const payload: WaveflamerPairingSnapshot = { ...snap, savedAt: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    /* quota / private mode — silent */
  }
}

export function loadWaveflamerPairing(): WaveflamerPairingSnapshot | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WaveflamerPairingSnapshot;
    if (!parsed || typeof parsed !== 'object' || !parsed.adapterId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearWaveflamerPairing(): void {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
