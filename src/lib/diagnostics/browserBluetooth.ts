/** Local browser capability only. Never enumerates or connects to devices. */
export type BluetoothAvailability = 'insecure' | 'unsupported' | 'available' | 'unavailable' | 'unknown' | 'error';
export interface BluetoothCapabilityApi {
  getAvailability?: () => Promise<boolean>;
}
export async function inspectBluetoothCapability(secureContext: boolean, api?: BluetoothCapabilityApi): Promise<BluetoothAvailability> {
  if (!secureContext) return 'insecure';
  if (!api) return 'unsupported';
  if (typeof api.getAvailability !== 'function') return 'unknown';
  try {
    const result = await api.getAvailability();
    return result === true ? 'available' : result === false ? 'unavailable' : 'unknown';
  } catch {
    return 'error';
  }
}
