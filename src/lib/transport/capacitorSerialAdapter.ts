/**
 * capacitorSerialAdapter — thin wrapper over an optional Capacitor USB-serial
 * plugin (Android native). The plugin is intentionally NOT declared as a
 * package.json dependency so the Lovable web bundle stays green; users install
 * it manually after `npx cap add android` — see docs/hardware/dmx-usb-mobile.md.
 */

import { SerialBridgeError, type SerialLink, type SerialOpenOpts } from './serialBridge';

interface CapacitorSerialPlugin {
  open(opts: {
    baudRate: number;
    dataBits?: number;
    stopBits?: number;
    parity?: string;
  }): Promise<{ connectionId: string; vendorId?: number; productId?: number; label?: string }>;
  write(opts: { connectionId: string; data: string }): Promise<void>;
  close(opts: { connectionId: string }): Promise<void>;
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return typeof btoa !== 'undefined' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
}

async function resolvePlugin(): Promise<CapacitorSerialPlugin | null> {
  const g = globalThis as any;
  if (g.CapacitorUsbSerial) return g.CapacitorUsbSerial as CapacitorSerialPlugin;
  const plugins = g.Capacitor?.Plugins;
  if (plugins?.UsbSerial) return plugins.UsbSerial as CapacitorSerialPlugin;
  if (plugins?.CapacitorUsbSerial) return plugins.CapacitorUsbSerial as CapacitorSerialPlugin;
  return null;
}

export async function openCapacitorSerialLink(opts: SerialOpenOpts): Promise<SerialLink> {
  const plugin = await resolvePlugin();
  if (!plugin) {
    throw new SerialBridgeError(
      'plugin-missing',
      'Plugin USB-serial ausente. Instale após `npx cap add android`.',
    );
  }
  let handle: { connectionId: string; vendorId?: number; productId?: number; label?: string };
  try {
    handle = await plugin.open({
      baudRate: opts.baudRate,
      dataBits: opts.dataBits ?? 8,
      stopBits: opts.stopBits ?? 1,
      parity: opts.parity ?? 'none',
    });
  } catch (err: any) {
    const msg = err?.message || String(err);
    if (/denied|permission/i.test(msg)) throw new SerialBridgeError('denied', msg);
    if (/no device|not found/i.test(msg)) throw new SerialBridgeError('no-device', msg);
    throw new SerialBridgeError('io', msg);
  }

  let chain: Promise<void> = Promise.resolve();
  let closed = false;
  return {
    info: {
      transport: 'capacitor-usb',
      label: handle.label || 'USB Nativo',
      vendorId: handle.vendorId,
      productId: handle.productId,
    },
    write(bytes: Uint8Array) {
      if (closed) {
        return Promise.reject(new SerialBridgeError('disconnected', 'Conexão nativa encerrada'));
      }
      const attempt = chain.then(() =>
        plugin.write({ connectionId: handle.connectionId, data: toBase64(bytes) }),
      );
      chain = attempt.catch(() => {}); // keep queue alive
      return attempt;
    },
    async close() {
      closed = true;
      try { await plugin.close({ connectionId: handle.connectionId }); } catch { /* ignore */ }
    },
  };
}
