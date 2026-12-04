/**
 * serialBridge — unified serial-link facade.
 *
 * Tries Web Serial → Capacitor USB-serial (native) → WebUSB FTDI bulk
 * in that order (or honours `preferred`). Never falls back silently:
 * every attempt reports a typed SerialBridgeError with a `reason` code
 * so UI can render an honest, actionable message.
 */

import { getPlatformCapabilities } from '@/lib/platformCapabilities';
import { openWebUsbFtdiLink } from './webusbFtdiAdapter';
import { openCapacitorSerialLink } from './capacitorSerialAdapter';

export type SerialTransportKind =
  | 'web-serial'
  | 'capacitor-usb'
  | 'webusb-ftdi';


export type SerialBridgeReason =
  | 'unavailable'
  | 'denied'
  | 'no-device'
  | 'plugin-missing'
  | 'disconnected'
  | 'io';

export class SerialBridgeError extends Error {
  constructor(public readonly reason: SerialBridgeReason, message: string) {
    super(message);
    this.name = 'SerialBridgeError';
  }
}

/**
 * Human-readable PT labels + suggested next action for each bridge reason.
 * Consumers (wizard, panel) render these instead of raw error messages.
 */
export function describeTransportFailure(reason: SerialBridgeReason | string): {
  label: string;
  action: string;
} {
  const caps = (() => { try { return getPlatformCapabilities(); } catch { return null; } })();
  const isIOS = caps?.platform === 'ios';
  switch (reason) {
    case 'unavailable':
      return isIOS
        ? { label: 'iOS não suporta USB-DMX no navegador', action: 'Use Art-Net por Wi-Fi ou conecte via Chrome/Edge no desktop.' }
        : { label: 'Transporte USB indisponível', action: 'Use Chrome/Edge no desktop ou o app Android nativo.' };
    case 'denied':
      return { label: 'Permissão de porta negada', action: 'Aceite o prompt do navegador e tente novamente.' };
    case 'no-device':
      return { label: 'Nenhum dispositivo selecionado', action: 'Plugue o USB-DMX e escolha a porta no picker.' };
    case 'plugin-missing':
      return isIOS
        ? { label: 'iOS não expõe USB nativo', action: 'Use Art-Net (Wi-Fi) — Web Serial/USB não existem no iOS.' }
        : { label: 'Plugin USB nativo ausente', action: 'No app Android: reinstale ou execute npx cap sync.' };
    case 'io':
      return { label: 'Falha de I/O na porta', action: 'Desconecte e reconecte o cabo, depois tente de novo.' };
    case 'disconnected':
      return { label: 'Cabo desconectado', action: 'Reconecte o USB-DMX e reabra a conexão no assistente.' };
    default:
      return { label: 'Erro de transporte', action: 'Verifique cabo, porta e permissões.' };
  }
}

export interface SerialOpenOpts {
  baudRate: number;
  dataBits?: number;
  stopBits?: number;
  parity?: string;
  /** Force a specific transport (falls back to auto if unavailable). */
  preferred?: SerialTransportKind;
}

export interface SerialLink {
  write(bytes: Uint8Array): Promise<void>;
  /**
   * Optional read pump. Returns the next chunk received on the link, or
   * `null` if `timeoutMs` elapsed with no data. Not every transport
   * implements this yet — callers must feature-detect (`typeof read === 'function'`).
   */
  read?(timeoutMs: number): Promise<Uint8Array | null>;
  /** Register a callback fired when the underlying port is physically removed. */
  onDisconnect?(cb: () => void): void;
  close(): Promise<void>;
  readonly info: {
    transport: SerialTransportKind;
    label: string;
    vendorId?: number;
    productId?: number;
  };
}


export function listAvailableTransports(): SerialTransportKind[] {
  const caps = getPlatformCapabilities();
  const out: SerialTransportKind[] = [];
  if (caps.hasWebSerial) out.push('web-serial');
  if (caps.hasCapacitorSerial) out.push('capacitor-usb');
  if (caps.hasWebUsb) out.push('webusb-ftdi');
  return out;
}

async function openWebSerialLink(opts: SerialOpenOpts): Promise<SerialLink> {
  const nav: any = typeof navigator !== 'undefined' ? navigator : {};
  if (!nav.serial) {
    throw new SerialBridgeError('unavailable', 'Web Serial não disponível');
  }
  let port: any;
  try {
    port = await nav.serial.requestPort();
  } catch (err: any) {
    if (err?.name === 'NotFoundError') {
      throw new SerialBridgeError('no-device', 'Nenhuma porta selecionada');
    }
    throw new SerialBridgeError('denied', err?.message || 'Acesso à porta negado');
  }
  try {
    await port.open({
      baudRate: opts.baudRate,
      dataBits: opts.dataBits ?? 8,
      stopBits: opts.stopBits ?? 1,
      parity: opts.parity ?? 'none',
      bufferSize: 4096,
    });
  } catch (err: any) {
    throw new SerialBridgeError('io', err?.message || 'Falha ao abrir porta');
  }
  const writer = port.writable.getWriter();
  const info = (typeof port.getInfo === 'function' ? port.getInfo() : {}) || {};
  // Sequential write queue: `chain` absorbs errors so the queue keeps
  // running, but each `write()` returns its own attempt promise so callers
  // observe I/O failures instead of silently succeeding.
  let chain: Promise<void> = Promise.resolve();
  let disconnected = false;
  let onDisconnect: (() => void) | null = null;
  const nav2: any = navigator;
  const disconnectHandler = (evt: any) => {
    if (evt?.port && evt.port === port) {
      disconnected = true;
      onDisconnect?.();
    }
  };
  try { nav2.serial?.addEventListener?.('disconnect', disconnectHandler); } catch { /* ignore */ }

  let reader: any = null;
  function ensureReader() {
    if (!reader && port.readable) reader = port.readable.getReader();
    return reader;
  }
  return {
    info: {
      transport: 'web-serial',
      label: 'Web Serial',
      vendorId: info.usbVendorId,
      productId: info.usbProductId,
    },
    write(bytes: Uint8Array) {
      if (disconnected) {
        return Promise.reject(new SerialBridgeError('disconnected', 'Porta desconectada'));
      }
      const attempt = chain.then(() => writer.write(bytes));
      chain = attempt.catch(() => {}); // keep queue alive for next frame
      return attempt;
    },
    onDisconnect(cb: () => void) { onDisconnect = cb; },
    async read(timeoutMs: number) {
      const r = ensureReader();
      if (!r) return null;
      let timer: any;
      const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), Math.max(1, timeoutMs));
      });
      try {
        const race = await Promise.race([
          r.read().then((res: any) => (res?.done ? null : (res?.value as Uint8Array) ?? null)),
          timeout,
        ]);
        return race;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
    async close() {
      try { nav2.serial?.removeEventListener?.('disconnect', disconnectHandler); } catch { /* ignore */ }
      // Cada etapa com timeout defensivo — em Chrome/Android, se o cabo
      // foi arrancado antes do close(), writer.close() e port.close()
      // podem nunca resolver e travar o botão "Reconectar" do wizard.
      const withDeadline = <T,>(p: Promise<T>, ms: number) =>
        Promise.race<T | null>([
          p.then((v) => v as T | null),
          new Promise<null>((r) => setTimeout(() => r(null), ms)),
        ]);
      try { if (reader) { await withDeadline(reader.cancel(), 300); reader.releaseLock(); } } catch { /* ignore */ }
      try { await withDeadline(writer.close(), 300); } catch { /* ignore */ }
      try { writer.releaseLock(); } catch { /* ignore */ }
      try { await withDeadline(port.close(), 500); } catch { /* ignore */ }
    },
  } as SerialLink;
}


const ORDER: SerialTransportKind[] = [
  'web-serial',
  'capacitor-usb',
  'webusb-ftdi',
];

async function tryOpen(
  kind: SerialTransportKind,
  opts: SerialOpenOpts,
): Promise<SerialLink> {
  switch (kind) {
    case 'web-serial': return openWebSerialLink(opts);
    case 'capacitor-usb': return openCapacitorSerialLink(opts);
    case 'webusb-ftdi': return openWebUsbFtdiLink(opts);
  }
}

export async function openSerialLink(opts: SerialOpenOpts): Promise<SerialLink> {
  const available = listAvailableTransports();
  const preferred = opts.preferred;
  const queue: SerialTransportKind[] = [];
  if (preferred && available.includes(preferred)) queue.push(preferred);
  for (const k of ORDER) if (available.includes(k) && !queue.includes(k)) queue.push(k);

  if (queue.length === 0) {
    throw new SerialBridgeError(
      'unavailable',
      'Nenhum transporte serial disponível neste dispositivo',
    );
  }

  const errors: string[] = [];
  for (const kind of queue) {
    try {
      return await tryOpen(kind, opts);
    } catch (err: any) {
      const reason: SerialBridgeReason = err?.reason || 'io';
      errors.push(`${kind}:${reason}`);
      // no-device / denied are user choices — stop trying other transports.
      if (reason === 'no-device' || reason === 'denied') throw err;
    }
  }
  throw new SerialBridgeError('io', `Falha em todos os transportes (${errors.join(', ')})`);
}
